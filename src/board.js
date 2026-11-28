// Board generator carried over from the original index.html
// ── RNG ───────────────────────────────────────────────────────────────────────
function makeRng(seed) {
  let s = seed >>> 0;
  return {
    next() { s ^= s<<13; s ^= s>>>17; s ^= s<<5; return (s>>>0)/4294967296; },
    int(lo,hi){ return lo+Math.floor(this.next()*(hi-lo+1)); },
    pick(a){ return a[this.int(0,a.length-1)]; },
    shuffle(a){ const b=[...a]; for(let i=b.length-1;i>0;i--){const j=this.int(0,i);[b[i],b[j]]=[b[j],b[i]];} return b; }
  };
}

// ── GRID (4×4) ────────────────────────────────────────────────────────────────
const COLS=4, ROWS=4, SIZE=16;
function adjacent(a,b){ const ar=a>>2,ac=a&3,br=b>>2,bc=b&3; return Math.abs(ar-br)<=1&&Math.abs(ac-bc)<=1&&a!==b; }
function neighbors(i){ const r=i>>2,c=i&3,res=[]; for(let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++){if(!dr&&!dc)continue;const nr=r+dr,nc=c+dc;if(nr>=0&&nr<ROWS&&nc>=0&&nc<COLS)res.push(nr*COLS+nc);} return res; }

// ── WORD BANK ─────────────────────────────────────────────────────────────────
const SEEDS = {
  4:['able','arch','barn','beat','bold','calm','dark','earn','face','fame','fast','find','fire','foam','fold','form','free','gain','gale','game','gate','glow','grab','hare','harm','heal','hope','horn','lame','land','lane','last','late','lead','lean','leap','lime','line','link','lone','love','made','main','male','mark','mate','mend','mile','mild','mine','name','near','neat','palm','pane','park','part','path','peak','plan','play','plea','plot','plow','pole','pond','pore','pose','rage','rail','rain','rake','ramp','rang','rank','rate','read','real','reap','ring','road','roam','roar','rode','roll','rose','rule','sage','sake','sale','sand','sane','save','scan','seal','seam','self','send','shed','ship','shop','shot','show','shut','side','sign','silk','sing','sink','size','skip','slam','slap','slim','slip','slot','slow','soak','soar','soft','sold','sole','some','song','sore','soul','soup','span','spar','spin','spit','spot','spur','stem','step','stop','stun','suit','sung','sunk','sure','surf','swap','sway','swim','tack','tale','tall','tame','task','team','tear','tell','tend','tent','term','test','tide','time','toil','told','tone','took','tool','torn','toss','tour','town','trim','trip','true','tube','tune','turf','turn','type','vale','vary','veil','vine','vote','wade','wake','walk','wall','wand','want','ward','warm','wash','wave','wear','well','went','wide','wild','will','wilt','wink','wipe','wire','wise','wish','woke','word','work','wrap'],
  5:['stone','share','plant','break','flame','grace','blend','crane','drape','flake','glare','plane','stare','brave','clean','close','dream','frame','gleam','glade','lapse','phase','place','plank','prose','scale','shade','shake','shape','skate','slate','slave','snare','space','spare','spade','stake','stale','stand','stark','stave','steam','steel','steep','steer','stern','store','storm','story','stove','swear','sweep','sweet','swept','swore','sworn','taste','tiger','times','tired','tower','towns','trace','trade','trail','train','trait','tramp','trash','tread','treat','trend','trial','tribe','trick','tried','groan','grope','grove','grows','guard','guide','guild','guile','guise','gusto','bland','blaze','bleed','bless','blind','block','blown','bonus','boost','bound','brain','brand','bread','broke','brown','brush','built','burst','cabin','carry','catch','cease','chain','chair','chalk','chart','chase','cheap','check','cheer','chest','chief','child','choir','chord','claim','class','clear','cliff','climb','cling','clone','cloth','cloud','coach','coast','coral','count','court','cover','crack','craft','crash','cream','creed','creek','creep','crime','cross','crowd','crown','crush','crust','cycle','daily','dance','debut','delay','dense','depth','devil','dirty','ditch','doubt','draft','drain','drank','dread','dress','dried','drift','drink','drive','drove','drunk','drown','dying','eagle','earth','eight','elite','empty','enemy','enjoy','enter','equal','error','essay','event','every','exact','exist','extra','fable','fairy','faith','false','fancy','fatal','fault','feast','fever','fiber','field','fifth','fight','final','flash','fleet','flesh','flock','flood','floor','flown','fluid','flute','force','forge','forth','found','frank','fraud','fresh','front','frost','froze','fruit','glass','gloat','gloom','glory','gloss','glove','going','grade','grain','grand','grant','grasp','graze','great','greed','green','greet','grief','grind','gross','group','grown','habit','happy','harsh','haven','heart','heavy','herbs','hinge','hobby','holly','honey','honor','horse','hotel','house','human','humor','hurry','image','imply','issue','joust','judge','juice','label','lance','large','laser','later','laugh','layer','learn','lease','leave','legal','lemon','level','light','limit','liner','liver','local','lodge','logic','loose','lower','loyal','lucky','lunch','magic','major','maker','manor','maple','march','match','maybe','mayor','media','mercy','merit','metal','meter','might','miner','minor','minus','moose','moral','mound','mount','mouse','mouth','movie','music','naval','never','night','noise','north','noted','novel','nurse','occur','ocean','offer','often','olive','onset','orbit','order','outer','paint','panel','panic','pasta','pause','peace','pearl','penny','perch','peril','phone','photo','piano','piece','pilot','plain','plate','plead','pluck','plume','point','polar','porch','pouch','pound','power','press','price','pride','prime','print','prior','prize','probe','prone','proof','proud','prove','prowl','pulse','punch','purse','query','quest','quick','quiet','radar','radio','raise','rally','ranch','range','rapid','reach','rebel','refer','reign','relax','repay','reply','rider','right','rigid','risky','rival','river','robot','rocky','rogue','rough','round','route','royal','ruler','saint','salad','sauce','scene','scent','score','scout','seize','sense','serve','seven','shame','sharp','sheep','sheer','shell','shift','shore','short','shout','sight','since','sixty','skill','skull','sleep','slice','slide','slope','small','smart','smash','smell','smile','smoke','snake','snare','sniff','solid','solve','sound','south','speak','spear','speed','spend','spill','spoke','spoon','sport','spray','stack','staff','stage','stain','stair','stamp','state','steak','stick','stiff','still','sting','stink','stock','stood','stool','strap','straw','stray','strip','stump','stunt','style','sugar','surge','swamp'],
  6:['random','strong','stream','candle','bridge','castle','marble','sample','gravel','simple','silver','corner','danger','finger','flower','garden','gentle','golden','handle','jungle','kernel','linger','mantle','orange','ponder','purple','single','stable','stolen','tender','travel','tangle','wander','winter','wonder','luster','glance','stance','chance','prince','prance','launch','branch','crunch','clench','render','banter','canter','dancer','primal','formal','normal','mortal','portal','carpet','target','parcel','pardon','carbon','rental','mental','dental','pencil','temple','tremor','mentor','center','slender','blender','fonder','lament','lander','gravel','marvel','mingle','tingle','ginger','singer','hinder','binder','finder','cinder','fender','gender','lender','corner','hornet','bonnet','planet','garnet','basket','casket','goblet','cornet','tangle','mangle','dangle','rental','mental','gentle','lentil','sample','mortal','portal','formal','normal'],
  7:['strange','blanket','thunder','plunder','counter','monster','shelter','clamber','blaster','chapter','glisten','pattern','scatter','shatter','cluster','flutter','grinder','plaster','printer','scratch','slanted','granted','planted','slender','blender','strangle','trample','example','scanner','planner','spanner','grandeur','stranded','trampled','clambers','chambers','splendor','splendid','calendar','wandered','trending','grandest','standard'],
  8:['blankets','splinter','clusters','scatters','patterns','chapters','shelters','monsters','counters','chandler','stampede','planners','scanners','stranger','stranded','grandest','clansman','slanders','calendar','cylinder','wanderers','wanderer','grandeur','strangles','standing','bystander','wandering','pandering','rendering','wondering','flounders','laundered','launchers'],
  9:['strangled','blanketed','sheltered','clustered','plundered','countered','carpenter','carpentry','plastered','patterned','bystander','wandering','rendering','laundered','launderer','launchers','strangler','grandeurs','thundering','slandering','chandelier','scattering','blanketing','clustering','shattering','countering'],
  10:['scattering','slandering','thundering','wanderings','laundering','chandelier','blanketing','sheltering','clustering','plastering','shattering','countering','plundering']
};

// ── BOARD GENERATION ─────────────────────────────────────────────────────────
function generateBoard(seed) {
  const rng = makeRng(seed);
  const board = new Array(SIZE).fill(null);

  // Full DFS backtracking placer
  function dfs(letters, depth, path, used) {
    if (depth === letters.length) return true;
    const last = path[path.length-1];
    for (const n of rng.shuffle(neighbors(last))) {
      if (used.has(n)) continue;
      if (board[n] !== null && board[n] !== letters[depth]) continue;
      const was = board[n];
      board[n] = letters[depth];
      path.push(n); used.add(n);
      if (dfs(letters, depth+1, path, used)) return true;
      path.pop(); used.delete(n);
      board[n] = was;
    }
    return false;
  }

  function tryPlace(word) {
    const L = word.toUpperCase().split('');
    const snap = [...board];
    for (const start of rng.shuffle([...Array(SIZE).keys()])) {
      if (board[start] !== null && board[start] !== L[0]) continue;
      const was = board[start];
      board[start] = L[0];
      const path = [start], used = new Set([start]);
      if (dfs(L, 1, path, used)) return true;
      board[start] = was;
    }
    board.splice(0,SIZE,...snap);
    return false;
  }

  // Phase 1: try to anchor one long word (8→7→9)
  let anchored = false;
  for (const len of [8,7,9,6,10]) {
    const pool = rng.shuffle([...(SEEDS[len]||[])]);
    for (const w of pool.slice(0,15)) {
      if (tryPlace(w)) { anchored=true; break; }
    }
    if (anchored) break;
  }

  // Phase 2: fill with 3–4 medium words
  const mids = rng.shuffle([
    ...rng.shuffle(SEEDS[6]).slice(0,10),
    ...rng.shuffle(SEEDS[5]).slice(0,10),
    ...rng.shuffle(SEEDS[4]).slice(0,8),
  ]);
  let mp=0;
  for (const w of mids) { if(mp>=4)break; if(tryPlace(w))mp++; }

  // Phase 3: BFS fill remaining with balanced letters
  const VOWELS = new Set(['A','E','I','O','U']);
  const FV = 'AAAAAEEEEEEIIIIOOOOUU';
  const FC = 'BBBCCDDDFFGGGHHHHHLLLLLMMMNNNNNPPPPRRRRRSSSSSTTTTTTTT';
  function fill(i) {
    const nb = neighbors(i).filter(n=>board[n]!==null);
    const vr = nb.length===0 ? 0.4 : nb.filter(n=>VOWELS.has(board[n])).length/nb.length;
    return vr<0.38 ? rng.pick(FV) : rng.pick(FC);
  }
  const q=[], seen=new Set();
  for(let i=0;i<SIZE;i++) if(board[i]!==null){q.push(i);seen.add(i);}
  if(!q.length){q.push(7);seen.add(7);}
  let qi=0;
  while(qi<q.length){ const c=q[qi++]; for(const n of neighbors(c)) if(board[n]===null&&!seen.has(n)){board[n]=fill(n);seen.add(n);q.push(n);} }
  for(let i=0;i<SIZE;i++) if(board[i]===null) board[i]=fill(i);
  return board;
}

// ── SCORING ───────────────────────────────────────────────────────────────────
function scoreWord(len) {
  const pts=[0,0,0,100,400,800,1400,2000,2600,3400,4200,4200];
  return pts[Math.min(len,11)];
}

export { generateBoard, neighbors, scoreWord };
