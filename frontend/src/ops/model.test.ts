import { expect, it } from 'vitest'
import { queue, totals, type Order } from './model'

it('prioriza los compromisos individuales sin duplicar el cierre', () => {
  const order = {
    task: 'Entregar',
    due: '2026-12-12T18:00',
    tasks: [
      { id: '1', task: 'Llamar', due: '2026-12-12T09:00', owner: 7 },
      { id: '2', task: 'Probar', done: '2026-12-11T12:00' },
    ],
  } as Order
  expect(queue([order]).map((item) => item.task)).toEqual(['Llamar', 'Entregar'])
})

it('distingue pago desconocido de cero y solo mide horas registradas', () => {
  const base = { fileVersion: 1, amount: 50000, cost: 20000, minutes: 30, paid: 0 }
  expect(totals([base, { ...base, minutes: 0, paid: null },
    { ...base, amount: null }] as Order[])).toMatchObject({
    amount: 100000, margin: 60000, unknown: 1, balance: 50000, perHour: 60000,
  })
})
