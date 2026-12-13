const test = require('node:test');
const assert = require('node:assert/strict');
const {formatDateTime,formatEventDate} = require('../lib/utils.ts');
test('Entrega e assinatura no horário de Brasília',()=>{
 const event=new Date('2026-12-13T11:46:00Z');
 assert.equal(formatDateTime(event),'13/12/2026 08:46');
 assert.equal(event.toISOString(),'2026-12-13T11:46:00.000Z');
 assert.equal(formatDateTime(null),'—');
});
test('Virada do dia em Brasília',()=>{
 assert.equal(formatDateTime('2026-12-13T02:59:00Z'),'12/12/2026 23:59');
 assert.equal(formatEventDate('2026-12-13T02:59:00Z'),'12/12/2026');
 assert.equal(formatDateTime('2026-12-13T03:00:00Z'),'13/12/2026 00:00');
});
