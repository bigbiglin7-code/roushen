// 云端文档：用户在自己的 Google 账号里放一小段脚本，只把指定文件夹里的月记交出来。
// 只有用户点“更新”才读一次，除了用户自己填的这个链接，不连别的地方。
import { readDoc } from './importers.js';
import { cleanName } from './store.js';

// 文件夹链接或编号，一行一个。文档的链接不算，免得把单个文件当成文件夹
export const folderIds = (s) => [...new Set([...String(s ?? '').matchAll(/(?:\/folders\/|[?&]id=|^|[\s,，、;；])([\w-]{20,80})(?=$|[\s,，、;；?&#/])/gm)].map((m) => m[1]))].slice(0, 10);
export const scriptUrl = (s) => String(s ?? '').match(/https:\/\/script\.google\.com\/(?:a\/[\w.-]+\/)?macros\/(?:a\/[\w.-]+\/)?s\/[\w-]{20,200}\/exec/)?.[0] || '';

// 给用户复制的脚本。只有勾了“里面有谷歌文档”才带后面那一段，免得多要一项权限
export const scriptFor = (ids, docs = false) => `// 肉身证券：把我的月记交给我自己手机上的程序看
// 只读下面这几个文件夹里的文字文件，不改、不删，别的文件夹不碰
const FOLDERS = ${JSON.stringify(ids)};

function doGet() {
  const files = [], skipped = [];
  try {
    for (const id of FOLDERS) {
      const folder = DriveApp.getFolderById(id), list = folder.getFiles();
      while (list.hasNext()) {
        const file = list.next(), name = folder.getName() + '/' + file.getName();
        if (file.isTrashed()) continue;
        if (/\\.(md|markdown|txt|csv)$/i.test(file.getName())) files.push({ name: name, text: file.getBlob().getDataAsString('UTF-8') });
${docs ? `        else if (file.getMimeType() === 'application/vnd.google-apps.document') files.push({ name: name, text: readDoc(file.getId()) });
` : ''}        else skipped.push(name);
      }
    }
  } catch (e) {
    return reply({ error: String(e.message || e) });
  }
  return reply({ files: files, skipped: skipped });
}
${docs ? `
function readDoc(id) {
  const url = 'https://docs.google.com/document/d/' + id + '/export?format=md';
  return UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } }).getContentText('UTF-8');
}
` : ''}
function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
`;

async function get(url, ms, more) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try { const r = await fetch(url, { signal: stop.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', ...more }); return await r.text(); } finally { clearTimeout(timer); }
}
// 没读到时，浏览器不说是网络不通还是没权限。再碰一下谷歌的首页，就分得清
async function blame() {
  try { await get('https://script.google.com/', 10000, { mode: 'no-cors' }); } catch { return '连不上谷歌。先开代理，再点一次更新。已有的记录照常用'; }
  return '连得上谷歌，但这个链接读不了。看看部署时“有访问权限的人员”选的是不是“任何人”，网址是不是整段复制的';
}
export async function fetchCloud(url, ms = 60000) {
  let body, o;
  try { body = await get(url, ms); } catch { throw new Error(await blame()); }
  try { o = JSON.parse(body); } catch { throw new Error('这个链接交回来的不是月记。脚本要整段粘贴、保存后重新部署'); }
  if (o?.error) throw new Error(`云端脚本没读成：${String(o.error).slice(0, 120)}`);
  if (!Array.isArray(o?.files)) throw new Error('这个链接交回来的不是月记。脚本要整段粘贴、保存后重新部署');
  const files = o.files.filter((f) => typeof f?.name === 'string' && typeof f.text === 'string').slice(0, 200);
  if (!files.length) throw new Error(o.skipped?.length ? '文件夹里没有能读的文件。要 .md、.txt 或 .csv；放的是谷歌文档的话，回设置里勾上再换一次脚本' : '文件夹是空的，没有月记');
  return files;
}

// 每份文件读成一个来源。读不出来的带着原因留下，它以前交来的记录不会被当成“删了”
export function readCloud(files, opts) {
  return files.map((f) => ({ ...f, name: cleanName(f.name) })).sort((a, b) => (a.name < b.name ? -1 : 1)).map(({ name, text }) => {
    try {
      const r = readDoc(text, name.split('/').pop(), opts);
      if (r.kind === 'backup') throw new Error('这是备份文件，不是月记');
      return { ...r, name, cloud: true };
    } catch (e) { return { name, cloud: true, recs: [], error: /[\u4e00-\u9fff]/.test(e?.message) ? e.message : '没读出来' }; }
  });
}
