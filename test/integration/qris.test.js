import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { migrate } from '../../src/database/migrator.js'
import { dropDatabase, tempDatabaseName } from './helpers.js'

test('QRIS meja: klaim, otorisasi, verifikasi bersamaan, referensi unik, dan kasir', async () => {
  assert.ok(['localhost', '127.0.0.1'].includes(process.env.MYSQL_HOST || '127.0.0.1'))
  process.env.MYSQL_DATABASE = tempDatabaseName('qris')
  await migrate({ database: process.env.MYSQL_DATABASE })
  const { pool } = await import('../../src/db.js')
  const { createOrder, claimQris, getOrder } = await import('../../src/services/orders.js')
  const { updateOrderPayment, updateOrderStatus } = await import('../../src/services/admin.js')
  const { requireStaff } = await import('../../src/middleware/auth.js')
  try {
    await pool.query("INSERT INTO categories (id,name) VALUES ('uji','Uji')")
    await pool.query("INSERT INTO menu_items (id,category_id,name,price) VALUES ('teh','uji','Teh',5000)")
    const [staff] = await pool.query("INSERT INTO staff_users (username,password_hash) VALUES ('uji','unused')")
    const payload = { paymentMethod: 'qris', tableNumber: '2', customer: { name: 'Uji' }, items: [{ itemId: 'teh', qty: 2 }], paidMethod: 'qris_manual' }
    const key = { idempotencyKey: randomUUID() }
    const { order } = await createOrder(payload, key)
    assert.equal(order.total, 10000)
    assert.equal((await createOrder(payload, key)).order.id, order.id)
    const pay = (id) => updateOrderPayment(id, 'qris_manual', staff.insertId, ' TEST-123 ')
    await assert.rejects(pay(order.id), { statusCode: 409 })
    const claims = await Promise.all([claimQris(order.id), claimQris(order.id)])
    const advance = (id, status) => updateOrderStatus(id, status, staff.insertId)
    const reverse = (id) => updateOrderPayment(id, null, staff.insertId)
    await assert.rejects(advance(order.id, 'diproses'), { statusCode: 409 })
    assert.ok(claims.every((claim) => claim.qrisClaimedAt && !claim.paid))
    const res = { clearCookie() {}, status(code) { assert.equal(code, 401); return this }, json() {} }
    await requireStaff({ headers: {} }, res, () => assert.fail('Akses anonim'))
    const confirmations = await Promise.allSettled([pay(order.id), pay(order.id)])
    assert.equal(confirmations.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal(confirmations.find((r) => r.status === 'rejected').reason.statusCode, 409)
    assert.equal((await getOrder(order.id)).paid, true)
    const race = await Promise.allSettled([reverse(order.id), advance(order.id, 'diproses')])
    assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal(race.find((r) => r.status === 'rejected').reason.statusCode, 409)
    if (race[0].status === 'fulfilled') {
      await pay(order.id)
      await advance(order.id, 'diproses')
    }
    for (const status of ['siap', 'selesai']) {
      await assert.rejects(reverse(order.id), { statusCode: 409 })
      await advance(order.id, status)
    }
    await assert.rejects(reverse(order.id), { statusCode: 409 })
    const second = (await createOrder(payload)).order
    await claimQris(second.id)
    await assert.rejects(pay(second.id), { statusCode: 409 })
    assert.equal((await getOrder(second.id)).paid, false)
    await advance(second.id, 'dibatalkan')
    // Pesanan lama bisa sudah diproses sebelum aturan verifikasi berlaku.
    for (const [current, next] of [['diproses', 'siap'], ['siap', 'selesai']]) {
      const legacy = (await createOrder(payload)).order
      await pool.execute('UPDATE orders SET status = ? WHERE order_code = ?', [current, legacy.id])
      await assert.rejects(advance(legacy.id, next), { statusCode: 409 })
    }
    const cash = (await createOrder({ ...payload, paymentMethod: 'cashier' })).order
    await assert.rejects(claimQris(cash.id), { statusCode: 409 })
    await advance(cash.id, 'diproses')
    assert.equal((await updateOrderPayment(cash.id, 'tunai', staff.insertId)).paidMethod, 'tunai')
    await reverse(cash.id)
  } finally {
    await pool.end()
    await dropDatabase(process.env.MYSQL_DATABASE)
  }
})
