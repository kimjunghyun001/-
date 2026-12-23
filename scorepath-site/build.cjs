const fs=require('node:fs'),path=require('node:path');
process.chdir(__dirname);
let base=process.env.SITE_URL||process.env.RENDER_EXTERNAL_URL;
if(!base||!/^https:\/\/[a-zA-Z0-9.-]+\/?$/.test(base)) throw Error('SITE_URL 또는 RENDER_EXTERNAL_URL에 공개 HTTPS 주소를 설정하세요.');
const url=new URL(base).origin+'/';
if(url==='https://e5jmcb0j26.onrender.com/')throw Error('기존 앱이 아닌 새 정적 사이트 주소를 사용하세요.');
let token=(process.env.GOOGLE_VERIFICATION||'').trim();
if(token.startsWith('<meta')&&token.includes('google-site-verification'))token=token.match(/content=["']([\w-]+)["']/)?.[1]||'!';
if(!/^[\w-]*$/.test(token))throw Error('Google HTML 태그의 content 값만 입력하세요.');
let meta='<link rel="canonical" href="'+url+'"><meta property="og:url" content="'+url+'">'+
(token?'<meta name="google-site-verification" content="'+token+'">':'')+
'<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@type':'WebSite',name:'스코어패스',alternateName:'ScorePath',url})+'</script>';
fs.mkdirSync('dist',{recursive:true});
const put=(file,data)=>fs.writeFileSync(path.join('dist',file),data);
put('index.html',fs.readFileSync('page.html','utf8').replace('<!--DEPLOY-->',meta));
put('robots.txt','User-agent: *\nAllow: /\nSitemap: '+url+'sitemap.xml\n');
put('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+url+'</loc></url></urlset>');
console.log('공식 사이트 주소',url,'소유권 태그 적용',!!token);
