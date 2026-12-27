// This page opens next to res/. The browser reads the same PNGs the app imports.
function projectSheet(all,resources) {
  const rows=all.map(({name})=>{
    const {launcher,notification}=resources(name);
    const status=Proof.steps.map(({label,size})=>{
      const path='res/drawable-'+label+'/'+notification+'.png';
      return `<span class="artwork">
        <span><img width="${size}" height="${size}" src="${path}" alt=""></span><small>${size} px</small>
        <a href="${path}" aria-label="${name} ${label}，${size} 像素"></a>
      </span>`;
    }).join('');
    const desktop='res/mipmap-xxxhdpi/'+launcher+'.png';
    return `<article>
      <div class="identity">
        <span class="artwork"><img src="${desktop}" width="78" height="78" alt="">
          <a href="${desktop}" aria-label="${name} 桌面图标"></a></span>
        <div><h2>${name}</h2><code>@mipmap/${launcher}</code><code>@drawable/${notification}</code></div>
      </div>
      <div class="strip">${status}</div>
    </article>`;
  }).join('\n');
  return `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file: data:; style-src 'unsafe-inline'">
<link rel="icon" href="data:,">
<title>Android 图标样张 | CircleIcons</title>
<style>
*{box-sizing:border-box}
body{margin:auto;width:min(1080px,92%);font:16px/1.6 "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#132e2b;background:#f7f8f5}
header,div,article,nav,section{display:flex;align-items:center}
header,article,section{justify-content:space-between;gap:20px}
nav{gap:16px}
header{padding:20px 0;border-bottom:1px solid #d9e0da;color:#105f51}
header b{font-size:20px;letter-spacing:-.4px}
a{color:inherit;text-underline-offset:.22em}
header a{font-size:14px}
section{margin:28px 0;flex-wrap:wrap}
h1,h2,p{margin:0}
h1{font-size:clamp(26px,3.5vw,36px);letter-spacing:-.03em}
p{color:#526863;margin-top:6px;font-size:14px}
label{display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer}
input{width:18px;height:18px;accent-color:#105f51}
article{padding:14px 0;border-top:1px solid #d9e0da;break-inside:avoid}
.identity{gap:18px;min-width:0}
.identity div{display:block;min-width:0;overflow-wrap:anywhere}
h2{font-size:20px;margin-bottom:5px;line-height:1.3}
code{display:block;color:#445f59;font:13px/1.65 Consolas,monospace}
img{display:block}
.strip{flex:0 0 min(51%,560px);display:grid;grid-template-columns:repeat(3,1fr) 1.1fr 1.35fr;background:#1c2a30;color:#f5fff9;gap:6px;padding:12px 16px;border-radius:14px;font-variant-numeric:tabular-nums}
.artwork{display:block;position:relative;text-align:center}
.artwork a{position:absolute;inset:0;border-radius:6px}
.artwork a:focus-visible{outline:3px solid #cc7625;outline-offset:2px}
.artwork:is(:hover,:focus-within) small{text-decoration:underline}
.strip .artwork span{display:grid;place-items:center;height:96px}
small{font-size:12px}
body:has(:checked) .strip{color:#132e2b;background:#e4eee8}
body:has(:checked) .strip img{filter:brightness(0)}
@media(max-width:860px){
  article{display:block;padding-block:22px}.strip{margin-top:12px}.identity{gap:14px}.identity img{width:64px;height:64px}
}
@media(max-width:470px){
  .strip{grid-template-columns:repeat(6,1fr);gap:14px 4px;padding:12px}
  .strip .artwork{grid-column:span 2}.strip .artwork:nth-child(n+4){grid-column:span 3}
  .strip .artwork:nth-child(-n+3) span{height:52px}
  header b{font-size:17px}header{gap:6px}header a{font-size:13px}nav{gap:9px}
  section{gap:6px;margin-block:18px}code{font-size:12px}
}
@page{
  size:A4;margin:15mm;
  @bottom-right{content:counter(page) ' / ' counter(pages);font:12px Consolas,monospace;color:#526863}
}
@media print{
  body{width:100%;background:white}
  header{padding:0 0 8px}header b{font-size:16px}label,nav,.artwork a,.hint{display:none}
  section{margin:10px 0}h1{font-size:24px}p{font-size:12px}
  article{display:flex;gap:8px;padding:7px 0}
  .identity{gap:10px}.identity img{width:54px;height:54px}code{font-size:11px}h2{font-size:16px}
  .strip{margin:0;flex-basis:330px;grid-template-columns:40px 40px 52px 78px 96px;gap:6px;padding:0}
  body .strip,body:has(:checked) .strip{background:white;color:#132e2b}
  .strip img{filter:brightness(0)}small{font-size:10px}
}
</style>
<header><b>CircleIcons</b><nav><a href="report.csv" download>检查表</a><a href="README.txt">接入说明</a></nav></header>
<section><div style="display:block"><h1>Android 图标样张</h1>
<p>${all.length} 枚桌面图标，${all.length*Proof.steps.length} 枚通知图标。<span class="hint">点图查看原文件。</span></p></div>
<label><input type="checkbox">浅色状态栏</label></section>
<main>${rows}</main>
</html>`;
}
