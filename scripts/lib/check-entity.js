'use strict';
/* Entity guard (card QCIbbVLu). One description for Trueline IT, one @id, no second identity.
   OFFICIAL is the approved text from 1 Dec 2026. Change it here and in templates/partials/organization.json together. */
const fs = require('fs'), path = require('path');
const OFFICIAL = 'We set up and run the tools that answer your customers for you. We work with trades and contractors, salons and clinics, professional firms, and property managers in Canada and the US.';
const ORG = 'https://truelineit.com/#organization';
const walk = (o, acc) => { if (Array.isArray(o)) o.forEach((v) => walk(v, acc)); else if (o && typeof o === 'object') { acc.push(o); Object.values(o).forEach((v) => walk(v, acc)); } return acc; };

module.exports = function checkEntity(DIR, err, pages) {
  const html = (rel) => fs.readFileSync(path.join(DIR, rel), 'utf8');
  const about = pages.includes('about.html') ? html('about.html') : '';
  if (about && !about.replace(/&nbsp;/g, ' ').includes('>' + OFFICIAL + '<')) err('about.html', 'About intro is not the official description word for word');
  let fullOn = [];
  pages.forEach((rel) => {
    const h = html(rel), blocks = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    blocks.forEach((b) => {
      let data; try { data = JSON.parse(b[1]); } catch (e) { return; }
      walk(data, []).forEach((n) => {
        const t = [].concat(n['@type'] || []);
        if ((t.includes('Organization') || t.includes('ProfessionalService')) && n.name === 'Trueline IT' && n['@id'] !== ORG) err(rel, 'Trueline IT organization node without @id ' + ORG + ' (a second identity)');
        if (n['@id'] === ORG && n.description !== undefined) {
          if (n.description !== OFFICIAL) err(rel, 'organization description is not the official description');
          if (!JSON.stringify(n.areaServed || []).includes('Canada') || !JSON.stringify(n.areaServed || []).includes('United States')) err(rel, 'organization node needs areaServed Canada and United States');
          fullOn.push(rel);
        }
        if (n['@id'] === ORG && n.sameAs !== undefined) {
          [].concat(n.sameAs).forEach((u) => { if (!/^https:\/\/[^\s]+$/.test(u) || /example|\.\.\./i.test(u)) err(rel, 'sameAs has a bad or placeholder URL: ' + u); });
        }
      });
    });
  });
  ['index.html', 'about.html'].forEach((rel) => { if (pages.includes(rel) && !fullOn.includes(rel)) err(rel, 'page must carry the full organization node'); });
};
