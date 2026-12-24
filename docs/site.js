const $ = selector => document.querySelector(selector);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const motion = $('#motion');
if (window.gsap && !reduced) {
  gsap.from('.copy > *', {y:18,opacity:0,duration:.65,stagger:.09,ease:'power3.out'});
  gsap.from('figure',{opacity:0,duration:1.1});
  const sweep = gsap.to('.scan',{top:'76%',duration:4,ease:'sine.inOut',repeat:-1,yoyo:true});
  motion.onclick = () => {
    sweep.paused(!sweep.paused());
    motion.textContent = sweep.paused()?'▶':'Ⅱ';
    motion.setAttribute('aria-label', sweep.paused()?'Resume scan':'Pause scan');
  };
} else motion.hidden = true;
const xs = [65,200,335];
for (const [i,x] of xs.entries()) {
  $('#labels').innerHTML += [39,173].map((y,j)=>'<rect x="'+(x-48)+'" y="'+(y-21)+'" width="96" height="43" rx="6" stroke="#34548b" fill="#101c33"/><text x="'+x+'" y="'+(y+5)+'">'+(j?'CT ':'Mask ')+(i+1)+'</text>').join('');
}
let swapped = false;
$('#swap').onclick = () => {
  swapped = !swapped;
  document.querySelectorAll('#wires path').forEach((line,i)=>{
    const d = 'M'+xs[i]+' 60L'+xs[swapped && i<2?1-i:i]+' 152';
    if(window.gsap && !reduced) gsap.to(line,{attr:{d},duration:.4,overwrite:true});
    else line.setAttribute('d',d);
  });
  $('.diagram').classList.toggle('error',swapped);
  $('strong').textContent = swapped?'2 mismatches':'3 of 3 match';
  $('#swap').textContent = swapped?'Restore references':'Swap references';
};
$('#copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('code').textContent);
    $('#copy').textContent = 'Copied';
  } catch {
    const range = document.createRange();
    range.selectNodeContents($('code'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    $('#copy').textContent = 'Selected for copying';
  }
  setTimeout(()=>$('#copy').textContent='Copy commands',2200);
};
