// Only the two rendered masks and their content IDs travel with a sheet.
const ReviewSheet = (() => {
  function build(deck) {
    const style=byId('ballot-style').textContent;
    const markup=byId('ballot-form').innerHTML;
    const player=byId('ballot-player').textContent;
    const contents=JSON.stringify(deck).replace(/</g,'\\u003c');
    return new Blob([`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>通知图标盲选</title>
<style>
*{box-sizing:border-box}
:root{font:16px/1.65 "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
  --ink:#132e2b;--green:#105f51;--muted:#526863;--rule:#d9e0da;--paper:#fff;--mint:#e2f2e9}
body{width:min(724px,92%);margin:0 auto;color:var(--ink);background:#fafbf8}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:14px;padding-block:18px}
header{border-bottom:1px solid var(--rule);font-size:15px}
header strong{font-size:20px;letter-spacing:-.04em;color:var(--green)}
main{padding:clamp(18px,4.2vh,44px) 0}
footer{border-top:1px solid var(--rule);font-size:14px;color:var(--muted)}
#status{color:var(--green);font-weight:600;text-align:center}
@media(prefers-color-scheme:dark){:root{--ink:#eef4ef;--green:#8bdbbd;--muted:#bbc8c3;--rule:#50615b;--paper:#132e2b;--mint:#23413a}body{background:#162421}}
${style}
</style>
</head>
<body>
<header><strong>CircleIcons</strong><span>通知图标盲选</span></header>
<main>${markup}</main>
<div role="status" id="status"></div>
<footer>完成后下载选择记录，交回出题人。JSON 只包含本次编号、缩图标识和选择，所有操作都在本机进行。</footer>
<script>
${player}
Ballot.start(document.querySelector('main'),${contents},'下载选择记录',record=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:'application/json'}));
  a.download='circleicons-'+record.answers[0].key.slice(0,8)+'.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  document.getElementById('status').textContent='已生成选择记录。修改后可以再次下载，导入时会更新同一份记录。';
});
<\/script>
</body></html>`],{type:'text/html;charset=utf-8'});
  }
  return {build};
})();
