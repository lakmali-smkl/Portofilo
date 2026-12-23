// About-section highlight cards: editable from the admin panel.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, login, silently, request } = require('./helpers');

let server;
let app;
let token;
const auth = () => ({ Authorization: `Bearer ${token}` });
const list = async () => (await request(app).get('/api/highlights')).body.data;

before(async () => {
  server = await setup();
  app = server.app;
  token = await login(app);
});
after(teardown);

describe('about highlight cards', () => {
  it('starts with the original four cards, publicly readable', async () => {
    const res = await request(app).get('/api/highlights');
    assert.equal(res.status, 200);
    const titles = res.body.data.sort((a, b) => a.order - b.order).map(h => h.title);
    assert.deepEqual(titles, ['University Student', 'Technology Enthusiast', 'Project Learner', 'Team Player']);
    assert.ok(res.body.data.every(h => h.icon && h.description));
  });

  it('only the owner can add, edit or delete', async () => {
    assert.equal((await request(app).post('/api/highlights').send({ title: 'X' })).status, 401);
    const id = (await list())[0].id;
    assert.equal((await request(app).put(`/api/highlights/${id}`).send({ title: 'X' })).status, 401);
    assert.equal((await request(app).delete(`/api/highlights/${id}`)).status, 401);
  });

  const ordered = async () => (await list()).sort((a, b) => a.order - b.order);
  const titlesInOrder = async () => (await ordered()).map(h => h.title);

  it('a new card takes the position it is given; the others move down', async () => {
    const res = await request(app).post('/api/highlights').set(auth())
      .send({ title: 'AI & Networking Research', icon: 'network', description: 'Smarter networks', order: '2' });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.order, 2);
    assert.equal(res.body.data.icon, 'network');
    assert.deepEqual(await titlesInOrder(),
      ['University Student', 'AI & Networking Research', 'Technology Enthusiast', 'Project Learner', 'Team Player']);
    assert.deepEqual((await ordered()).map(h => h.order), [1, 2, 3, 4, 5]);
  });

  it('requires a title', async () => {
    const res = await request(app).post('/api/highlights').set(auth()).send({ title: '  ' });
    assert.equal(res.status, 400);
  });

  it('moving a card down lands it exactly at the new position', async () => {
    const card = (await list()).find(h => h.title === 'University Student');
    const res = await request(app).put(`/api/highlights/${card.id}`).set(auth()).send({ title: card.title, order: '4' });
    assert.equal(res.body.data.order, 4);
    assert.deepEqual(await titlesInOrder(),
      ['AI & Networking Research', 'Technology Enthusiast', 'Project Learner', 'University Student', 'Team Player']);
  });

  it('a blank position sends the card to the end', async () => {
    const card = (await list()).find(h => h.title === 'AI & Networking Research');
    const res = await request(app).put(`/api/highlights/${card.id}`).set(auth()).send({ title: card.title, order: '' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.order, 5);
    assert.equal((await titlesInOrder())[4], 'AI & Networking Research');
  });

  it('deleting a card closes the gap', async () => {
    const card = (await list()).find(h => h.title === 'Technology Enthusiast');
    await request(app).delete(`/api/highlights/${card.id}`).set(auth());
    assert.deepEqual((await ordered()).map(h => h.order), [1, 2, 3, 4]);
  });

  it('deleting every card is respected after a restart', async () => {
    for (const h of await list()) {
      assert.equal((await request(app).delete(`/api/highlights/${h.id}`).set(auth())).status, 200);
    }
    await silently(() => server.initApp()); // what happens when the server restarts
    assert.equal((await list()).length, 0);
  });

  it('"Reset to defaults" brings the original four back', async () => {
    const res = await silently(() => request(app).post('/api/reset').set(auth()));
    assert.equal(res.status, 200);
    assert.equal((await list()).length, 4);
  });
});
