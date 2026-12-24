import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

process.env.BOT_TOKEN = '123:test';
process.env.DB_PATH = ':memory:';
const { verifyInitData } = await import('../src/server.ts');

function signed(age) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now()/1000)-age),
    query_id: 'sample',
    user: JSON.stringify({id:42,first_name:'Иван'}),
  });
  const key = createHmac('sha256','WebAppData').update(process.env.BOT_TOKEN).digest();
  const data = [...params].map(([k,v])=> k+'='+v).join('\n');
  params.set('hash',createHmac('sha256',key).update(data).digest('hex'));
  return params;
}

test('Telegram identity must be fresh and match the signed user', () => {
  const params = signed(1);
  assert.equal(verifyInitData(params.toString()),42);
  params.set('user','{"id":99}');
  assert.equal(verifyInitData(params.toString()),null);
  assert.equal(verifyInitData(signed(86401).toString()),null);
  assert.equal(verifyInitData(signed(-120).toString()),null);
  assert.equal(verifyInitData(''),null);
});
