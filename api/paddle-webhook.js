import crypto from 'crypto'
import { createClient } from '@supabase/supabase-js'

const ANNUAL_MS = 365 * 24 * 60 * 60 * 1000

async function readRawBody(req) {
  if (typeof req.body === 'string') return req.body
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8')
  const chunks = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function verifyPaddleSignature(rawBody, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false
  const parts = Object.fromEntries(
    String(signatureHeader)
      .split(';')
      .map((item) => item.trim().split('='))
      .filter(([k, v]) => k && v)
  )
  const ts = parts.ts
  const h1 = parts.h1
  if (!ts || !h1) return false

  const signedPayload = `${ts}:${rawBody}`
  const expected = crypto.createHmac('sha256', secret).update(signedPayload, 'utf8').digest('hex')

  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(h1, 'hex'))
  } catch {
    return false
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' })
  }

  const webhookSecret = (process.env.PADDLE_WEBHOOK_SECRET || '').trim()
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '')
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '')
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()

  if (!webhookSecret || !supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({
      ok: false,
      error: 'Missing PADDLE_WEBHOOK_SECRET, SUPABASE_URL, or SUPABASE_SERVICE_ROLE_KEY env vars',
    })
  }

  const rawBody = await readRawBody(req)
  const sigHeader = req.headers['paddle-signature']

  if (!verifyPaddleSignature(rawBody, sigHeader, webhookSecret)) {
    return res.status(401).json({ ok: false, error: 'Invalid Paddle signature' })
  }

  let event
  try {
    event = JSON.parse(rawBody)
  } catch {
    return res.status(400).json({ ok: false, error: 'Invalid JSON payload' })
  }

  const eventType = event?.event_type || ''
  if (eventType !== 'transaction.completed') {
    return res.status(200).json({ ok: true, ignored: true, eventType })
  }

  const tx = event?.data || {}
  const orderId = tx.id || ''
  const customUserId = tx?.custom_data?.user_id || ''
  const customerEmail = String(
    tx?.custom_data?.email || tx?.customer?.email || tx?.details?.customer_email || ''
  )
    .trim()
    .toLowerCase()

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  try {
    let userId = customUserId
    if (!userId && customerEmail) {
      const { data: listData } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
      const matched = (listData?.users || []).find(
        (u) => String(u.email || '').trim().toLowerCase() === customerEmail
      )
      if (matched?.id) userId = matched.id
    }

    if (!userId) {
      return res.status(200).json({
        ok: true,
        warning: 'No matching user_id or email found for transaction',
        orderId,
      })
    }

    // Read existing entitlement to avoid overwriting lifetime/owner accounts or losing remaining days
    const { data: existing } = await admin
      .from('user_entitlements')
      .select('plan_type, paid_ends_at')
      .eq('user_id', userId)
      .maybeSingle()

    if (existing?.plan_type === 'lifetime') {
      return res.status(200).json({ ok: true, preservedLifetime: true, userId })
    }

    const nowMs = Date.now()
    const currentEndMs = existing?.paid_ends_at ? new Date(existing.paid_ends_at).getTime() : 0
    const baseMs = currentEndMs > nowMs ? currentEndMs : nowMs
    const newPaidEndsAt = new Date(baseMs + ANNUAL_MS).toISOString()

    const { error: upsertErr } = await admin.from('user_entitlements').upsert(
      {
        user_id: userId,
        plan_type: 'annual',
        paid_at: new Date(nowMs).toISOString(),
        paid_ends_at: newPaidEndsAt,
        provider: 'paddle',
        order_id: orderId,
        updated_at: new Date(nowMs).toISOString(),
      },
      { onConflict: 'user_id' }
    )

    if (upsertErr) {
      return res.status(500).json({ ok: false, error: upsertErr.message })
    }

    return res.status(200).json({ ok: true, userId, plan: 'annual', paidEndsAt: newPaidEndsAt })
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Webhook processing error' })
  }
}
