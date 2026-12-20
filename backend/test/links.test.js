// Links typed without "https://" are accepted and fixed up.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, login, request } = require('./helpers');

let app;
let token;
let normalizeLink;
const auth = () => ({ Authorization: `Bearer ${token}` });

before(async () => {
  const server = await setup();
  app = server.app;
  normalizeLink = server.normalizeLink;
  token = await login(app);
});
after(teardown);

describe('normalizeLink', () => {
  const cases = [
    ['www.linkedin.com/in/kasunika-lakmali-27b5952a3', 'https://www.linkedin.com/in/kasunika-lakmali-27b5952a3'],
    ['linkedin.com/in/me', 'https://linkedin.com/in/me'],
    ['github.com/lakmali-smkl', 'https://github.com/lakmali-smkl'],
    ['  example.com  ', 'https://example.com'],
    ['example.com?x=1', 'https://example.com?x=1'],
    ['https://www.linkedin.com/in/me', 'https://www.linkedin.com/in/me'],
    ['http://old.example.com', 'http://old.example.com'],
    ['#contact', '#contact'],
    ['/page', '/page'],
    ['mailto:me@example.com', 'mailto:me@example.com'],
    ['me@example.com', 'me@example.com'],   // not a web address
    ['just words', 'just words'],
    ['', '']
  ];
  for (const [input, expected] of cases) {
    it(`"${input}" -> "${expected}"`, () => assert.equal(normalizeLink(input), expected));
  }
});

describe('saving links without https://', () => {
  it('profile LinkedIn and GitHub get https:// added', async () => {
    const res = await request(app).post('/api/profile').set(auth())
      .send({ linkedin: 'www.linkedin.com/in/kasunika-lakmali-27b5952a3', github: 'github.com/lakmali-smkl' });
    assert.equal(res.status, 200);
    const profile = (await request(app).get('/api/profile')).body.data;
    assert.equal(profile.linkedin, 'https://www.linkedin.com/in/kasunika-lakmali-27b5952a3');
    assert.equal(profile.github, 'https://github.com/lakmali-smkl');
  });

  it('project GitHub and demo links get https:// added (but #contact stays)', async () => {
    const res = await request(app).post('/api/projects').set(auth())
      .send({ title: 'P', category: 'web', description: 'd', tech: 'x', github: 'github.com/me/repo', demo: '#contact' });
    assert.equal(res.body.data.github, 'https://github.com/me/repo');
    assert.equal(res.body.data.demo, '#contact');
    const upd = await request(app).put(`/api/projects/${res.body.data.id}`).set(auth()).send({ demo: 'lakmali.onrender.com' });
    assert.equal(upd.body.data.demo, 'https://lakmali.onrender.com');
  });

  it('"link" fields on other sections get https:// added', async () => {
    for (const route of ['events', 'achievements', 'publications', 'testimonials']) {
      const res = await request(app).post(`/api/${route}`).set(auth()).send({ title: 'T', link: 'www.example.com/page' });
      assert.equal(res.body.data.link, 'https://www.example.com/page', route);
    }
  });
});
