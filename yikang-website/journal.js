const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const sections=all('main section'), menu=$('details'), links=all('nav a'), pictures=all('.picture div'), motion=!matchMedia('(prefers-reduced-motion: reduce)').matches
function fit(){
 pictures.forEach((el,i)=>{
  const w=el.clientWidth,h=el.clientHeight,u=Math.max(w,h)*1.018
  const focus=i?.5:document.body.matches('.weight')?.1:document.body.matches('.sleep')?.53:.46
  el.style.backgroundSize=3*u+'px '+3*u+'px'
  el.style.backgroundPosition=(-u*(i%3)-(u-w)/2)+'px '+(-u*Math.floor(i/3)-(u-h)*focus)+'px'
 })
}
let pending=false,active=-1
function paint(){
 pending=false
 let n=0
 sections.forEach((s,i)=>{
  const rect=s.getBoundingClientRect()
  if(rect.top<innerHeight*.42)n=i
  if(motion&&i&&rect.top<innerHeight&&rect.bottom>0)pictures[i].style.setProperty('--scale',1+.052*(innerHeight-rect.top)/(innerHeight+rect.height))
 })
 if(n!==active){
  active=n
  $('#meter').textContent='0'+(n+1)+' / 09'
  links.forEach((a,i)=>a.setAttribute('aria-current',i===n))
 }
 $('header i').style.transform='scaleX('+Math.min(1,Math.max(0,scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)))+')'
}
function update(){if(!pending){pending=true;requestAnimationFrame(paint)}}
addEventListener('scroll',update,{passive:true})
addEventListener('resize',()=>{fit();update()})
if(window.ResizeObserver){const ro=new ResizeObserver(()=>{fit();update()});pictures.forEach(p=>ro.observe(p))}
document.addEventListener('click',e=>{if(!e.target.closest('summary'))menu.open=false})
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.open=false})
$('#toggle').onclick=e=>e.currentTarget.setAttribute('aria-pressed',!document.body.classList.toggle('off'))
$('#size').onclick=e=>{
 const el=all('.copy p,.copy h2,.copy h3').find(p=>p.getBoundingClientRect().bottom>85)
 const y=el?.getBoundingClientRect().top
 e.currentTarget.textContent=document.documentElement.classList.toggle('large')?'字級 −':'字級 ＋'
 if(el&&y<innerHeight)scrollBy({top:el.getBoundingClientRect().top-y,behavior:"instant"})
 fit();update()
}
if(motion&&window.IntersectionObserver){
 document.body.classList.add('motion')
 const observer=new IntersectionObserver(items=>items.forEach(t=>{if(t.isIntersecting){t.target.classList.remove('waiting');observer.unobserve(t.target)}}),{rootMargin:'0px 0px -6%'})
 for(const el of [...all('figure'),...all('mark').map(m=>m.parentElement)]){
  el.classList.add('waiting');observer.observe(el)
 }
}
fit();paint()
let leaving
document.addEventListener('click',e=>{
 const a=e.target.closest('a')
 if(!a||a.origin!==location.origin||a.pathname===location.pathname||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||!motion)return
 e.preventDefault()
 if(leaving)return
 const v=$('#veil')
 v.style.animation='none';v.style.opacity=0
 void v.offsetWidth
 v.style.transition='opacity .23s';v.style.opacity=1
 leaving=setTimeout(()=>{if(a.pathname.endsWith('index.html'))location.replace(a.href);else location.assign(a.href);setTimeout(resetJournal,900)},245)
})
function resetJournal(){clearTimeout(leaving);leaving=null;$('#veil').style.opacity=0;menu.open=false;fit();update()}
addEventListener('pagehide',resetJournal)
addEventListener('pageshow',e=>{if(e.persisted)resetJournal()})
