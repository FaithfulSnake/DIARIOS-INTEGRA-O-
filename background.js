/* background.js — abre a tela dos Diários e manda PDFs para ela */

const APP = 'app.html';

function abrirApp(hash = 'inicio') {
  return chrome.tabs.create({ url: chrome.runtime.getURL(`${APP}#${hash}`) });
}

const pareceHttp = (u) => /^https?:\/\//i.test(u || '');
const parecePdf = (u) => pareceHttp(u) && /\.pdf(?:$|[?#])/i.test(u);

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'diarios-link', title: 'Analisar este PDF nos Diários', contexts: ['link'] });
    chrome.contextMenus.create({ id: 'diarios-pagina', title: 'Analisar este PDF nos Diários', contexts: ['page'], documentUrlPatterns: ['*://*/*.pdf', '*://*/*.pdf?*', '*://*/*.PDF'] });
    for (const [id, titulo] of [['tcema', 'TCE/MA'], ['dou', 'DOU'], ['doema', 'DOE MA'], ['domslz', 'DOM SLZ']]) {
      chrome.contextMenus.create({ id: `diarios-link-${id}`, parentId: 'diarios-link', title: `como ${titulo}`, contexts: ['link'] });
    }
    chrome.contextMenus.create({ id: 'diarios-link-auto', parentId: 'diarios-link', title: 'reconhecer sozinho', contexts: ['link'] });
  });
});

chrome.contextMenus.onClicked.addListener((info) => {
  const url = info.menuItemId === 'diarios-pagina' ? info.pageUrl : info.linkUrl;
  if (!pareceHttp(url)) return;
  const m = /^diarios-link-(tcema|dou|doema|domslz)$/.exec(String(info.menuItemId));
  abrirApp(`${m ? m[1] : 'inicio'}?url=${encodeURIComponent(url)}`);
});

chrome.action.onClicked.addListener((tab) => {
  if (parecePdf(tab?.url)) abrirApp(`inicio?url=${encodeURIComponent(tab.url)}`);
  else abrirApp('inicio');
});
