import chai from 'chai';
import fs from 'fs';
import path from 'path';
import vm from 'vm';

const { expect } = chai;

// Static GA4 checks for the wallet.herobase.io landing page (web/).
const repoRoot = process.cwd();
const indexHtml = fs.readFileSync(path.join(repoRoot, 'web', 'index.html'), 'utf8');
const ga4Js = fs.readFileSync(path.join(repoRoot, 'web', 'ga4.js'), 'utf8');

const scriptTags = (html: string): Array<{ attrs: string; body: string }> => {
  const tags: Array<{ attrs: string; body: string }> = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m = re.exec(html);
  while (m !== null) {
    tags.push({ attrs: m[1], body: m[2] });
    m = re.exec(html);
  }
  return tags;
};

const runGa4 = (hostname: string): unknown[] => {
  const pushed: unknown[] = [];
  const sandbox: Record<string, unknown> = {
    location: { hostname },
    dataLayer: pushed,
  };
  sandbox.window = sandbox;
  vm.runInNewContext(ga4Js, sandbox, { filename: 'web/ga4.js' });
  return pushed;
};

describe('wallet.herobase.io GA4 static wiring', () => {
  it('loads the G-E8BDXE1G2K Google tag from googletagmanager.com', () => {
    const gtm = scriptTags(indexHtml).filter(t =>
      /src=["']https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-E8BDXE1G2K["']/.test(t.attrs),
    );
    expect(gtm.length).to.equal(1);
  });

  it('loads the external /ga4.js init and has no inline GA script', () => {
    const tags = scriptTags(indexHtml);
    const external = tags.filter(t => /src=["']\/ga4\.js["']/.test(t.attrs));
    expect(external.length).to.equal(1);
    expect(external[0].body.trim()).to.equal('');

    const inlineGa = tags.filter(
      t => !/\bsrc\s*=/.test(t.attrs) && /gtag|dataLayer|googletagmanager|G-E8BDXE1G2K/.test(t.body),
    );
    expect(inlineGa.length).to.equal(0);
  });

  it('initializes GA4 only on wallet.herobase.io', () => {
    expect(ga4Js).to.contain('location.hostname !== "wallet.herobase.io"');
    const onWallet = runGa4('wallet.herobase.io');
    expect(onWallet.length).to.equal(2);
    expect(JSON.stringify(onWallet[1])).to.contain('G-E8BDXE1G2K');

    for (const other of ['herobase.io', 'www.wallet.herobase.io', 'localhost', 'evil.example']) {
      expect(runGa4(other).length, other).to.equal(0);
    }
  });
});
