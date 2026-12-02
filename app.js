// Cahier des comptes – programme
"use strict";
const CFG=window.FIREBASE_CONFIG||{};
const DEMO=!(CFG.apiKey&&CFG.projectId);
const ASSO=window.NOM_ASSOCIATION||"";
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const strip=s=>String(s==null?"":s).normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/\s+/g," ").trim();
const eur2=new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"});
const eur0=new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR",maximumFractionDigits:0});
const fm=v=>eur2.format(Math.abs(v)<0.005?0:v);
const fm0=v=>eur0.format(Math.abs(v)<0.5?0:v);
const sg=v=>(v>0.005?"+":"")+fm(v);
const pct=v=>isFinite(v)?(v*100).toFixed(0).replace("-","−")+" %":"n/a";
const cls=v=>v>0.005?"pos":v<-0.005?"neg":"";
const fdate=iso=>iso?iso.slice(8,10)+"/"+iso.slice(5,7)+"/"+iso.slice(0,4):"sans date";
const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const round2=v=>Math.round(v*100)/100;

/* ================= lecture de fichiers ================= */
const MO={jan:0,fev:1,mar:2,avr:3,mai:4,jun:5,jul:6,aou:7,sep:8,oct:9,nov:10,dec:11};
function parseDate(v){
  if(v==null||v==="")return null;
  const iso=(y,m,d)=>{const t=new Date(Date.UTC(y,m,d));return isNaN(t)?null:t.toISOString().slice(0,10)};
  if(typeof v==="number")return v>20000&&v<90000?new Date(Date.UTC(1899,11,30)+Math.round(v)*864e5).toISOString().slice(0,10):null;
  if(v instanceof Date)return iso(v.getFullYear(),v.getMonth(),v.getDate());
  const s=String(v).trim(); let m;
  if((m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s)))return iso(+m[1],+m[2]-1,+m[3]);
  if((m=/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(s)))return iso(+m[3]<100?2000+ +m[3]:+m[3],+m[2]-1,+m[1]);
  if((m=/^(\d{1,2})(?:er)?\s+([a-z.]+)\s+(\d{4})$/.exec(strip(s)))){
    let k=m[2].replace(".","").slice(0,3); if(k==="jui")k=m[2].startsWith("juil")?"jul":"jun";
    if(k in MO)return iso(+m[3],MO[k],+m[1]);
  }
  return null;
}
function parseNum(v){
  if(v==null||v==="")return 0;
  if(typeof v==="number")return isFinite(v)?v:0;
  const raw=String(v).replace(/[€\s  ]/g,"");
  if(/^[\d.,()]+([+\-*x×\/][\d.,()]+)+$/.test(raw)){try{const r=Function('"use strict";return ('+raw.replace(/,/g,".").replace(/[x×]/g,"*")+")")();if(isFinite(r))return Math.round(r*100)/100;}catch(e){}}
  const n=parseFloat(raw.replace(/\.(?=\d{3}(\D|$))/g,"").replace(",","."));
  return isFinite(n)?n:0;
}

/* ================= classement et calculs ================= */
const DEP_RULES=[
  ["Droits d'auteur (SACEM, SPRE)",/\bsacem\b|\bsacm\b|\bspre?\b/],
  ["Goodies & textile",/chapeau|bandana|goodies|textil|fanion|bracel/],
  ["Animation & spectacle",/\bdj|machprod|\bband\b|\bbandas\b|orchestre|sonorisation|rafiki|guso|sangria|sangrai|carte blanche|gonflable/],
  ["Frais bancaires",/frais|commission|tenue de compte|cotisation carte|\bcael\b|part sociale|diff deficit/],
  ["Matériel & équipement",/baffle|trepied|friteuse|coffret|tiroir|rangement|carafe|gourde/],
  ["Boissons",/\babd\b|dp distribution|get ?27|perrier|boisson/],
  ["Boulangerie & desserts",/barbini|\bpain\b|flute|beauzil|boulangerie|croustade|tarte|diant|pizza/],
  ["Traiteur & repas",/biard|billard|traiteur|repas|steack|saucisse|dario/],
  ["Courses & consommables",/super u|carrefour|courses|rouxel|amazon|\bgaz\b|ustensil/],
  ["Impression & communication",/chausson|affiche|imprimerie|livret|etiquette|banderol|bouteille/],
  ["Assurance & sécurité",/assurance|croix rouge|arnoux/]
];
function eventKey(name){
  const clean=String(name||"").replace(/\s+/g," ").trim().toUpperCase();
  let parent=clean, sub="";
  const i=clean.indexOf(" - ");
  if(i>0){parent=clean.slice(0,i).trim();sub=clean.slice(i+3).trim();}
  const m=/^(TEXTILLE|TEXTILE|GOODIES)\s+(\d{4})$/.exec(parent);
  if(m){sub=m[1];parent="FETE "+m[2];}
  return {parent,sub};
}
const POSTES_REC=["Buvette & caisse","Réservations (repas, emplacements)","Encarts publicitaires","Tour du village","Goodies & textile","Subvention","Dons","Intérêts","Autres produits"];
const POSTES_DEP=DEP_RULES.map(r=>r[0]).concat(["Divers"]);
const POSTES_SPE=["Fond de caisse","Mouvement interne"];
const POSTES_ALL=POSTES_REC.concat(POSTES_DEP,POSTES_SPE);
function kindOf(acc,e,d,interne){
  if(acc==="LA") return /interet/.test(e+" "+d)?"fonct":interne?"interne":"fonct";
  if(e==="transfert compte") return interne?"interne":"fonct";
  if(e==="autre"||e==="") return interne&&/livret|solde du compte|recuperation du compte/.test(d)?"interne":"fonct";
  if(/^investissement/.test(e)) return "invest";
  if(/^reunion|^ag\b|assemblee/.test(e)) return "fonct";
  return "event";
}
function classify(l){
  const d=strip(l.des), t=strip(l.type), e=strip(l.evt), manual=!!l.poste&&POSTES_ALL.includes(l.poste);
  l.kind=kindOf(l.acc,e,d,true);
  if(manual&&l.poste==="Mouvement interne") l.kind="interne";
  else if(manual&&l.kind==="interne") l.kind=kindOf(l.acc,e,d,false);
  const k=eventKey(l.evt); l.parent=k.parent; l.sub=k.sub;
  const m=/(\d{4})/.exec(l.parent);
  l.year=l.kind==="event"&&m?+m[1]:(l.iso?+l.iso.slice(0,4):null);
  l.family=l.parent.replace(/\s*\d{4}\s*/," ").replace(/\s+/g," ").trim();
  l.fdc=false;
  if(l.kind==="event"){
    if(l.dep>0&&t==="retrait"&&!/paiement/.test(d)) l.fdc=true;
    if(l.rec>0&&/fond de caisse|retour monnaie/.test(d)&&!/\bdont\b/.test(d)) l.fdc=true;
  }
  const ss=strip(l.sub);
  if(l.kind==="interne") l.cat="Mouvement interne";
  else if(l.fdc) l.cat="Fond de caisse";
  else if(l.dep>0){
    l.cat="Divers";
    for(const [n,re] of DEP_RULES){ if(re.test(d)){l.cat=n;break;} }
    if(l.cat==="Divers"||l.cat==="Courses & consommables"||l.cat==="Impression & communication"){
      if(/textil|goodies/.test(ss)) l.cat="Goodies & textile";
      else if(ss==="repas"&&l.cat==="Divers") l.cat="Traiteur & repas";
      else if(l.kind==="invest") l.cat="Matériel & équipement";
    }
  } else {
    if(/interet/.test(e+" "+d)) l.cat="Intérêts";
    else if(/subvention/.test(d)) l.cat="Subvention";
    else if(/textil|goodies/.test(ss)||/chapeau|bandana|textil/.test(d)) l.cat="Goodies & textile";
    else if(/tour du village/.test(d)) l.cat="Tour du village";
    else if(/encart/.test(strip(l.parent))||/encart/.test(d)) l.cat="Encarts publicitaires";
    else if(ss==="repas"||/repas|hello ?asso/.test(d)) l.cat="Réservations (repas, emplacements)";
    else if(l.kind==="event") l.cat="Buvette & caisse";
    else l.cat="Autres produits";
  }
  if(l.rec>0) l.pay=/hello ?asso/.test(d)?"HelloAsso":t==="cb"?"Carte bancaire":/cheque/.test(t)||/cheque/.test(d)?"Chèques":/depot|espece/.test(t)?"Espèces":"Virement";
  l.autoCat=l.cat;
  if(manual&&l.poste!=="Mouvement interne"){
    l.fdc=l.poste==="Fond de caisse"&&l.kind==="event";
    l.cat=l.poste==="Fond de caisse"&&!l.fdc?"Divers":l.poste;
  }
  return l;
}
function build(ecr){
  const sorted=[...ecr].sort((a,b)=>(a.date||"")<(b.date||"")?-1:(a.date||"")>(b.date||"")?1:(a.ordre||0)-(b.ordre||0));
  const lines=sorted.map((e,i)=>classify({n:i,id:e.id,acc:e.compte==="LA"?"LA":"CC",iso:e.date||null,evt:String(e.evenement||""),des:String(e.designation||""),rec:+e.recette||0,dep:+e.depense||0,type:String(e.type||""),com:String(e.commentaire||""),pointe:!!e.pointe,poste:String(e.poste||""),ref:e.releveRef||"",pieces:e.pieces&&e.pieces.length?e.pieces:null}));
  const evs=new Map();
  for(const l of lines){
    if(l.kind!=="event")continue;
    let e=evs.get(l.parent);
    if(!e){e={name:l.parent,family:l.family,year:l.year,lines:[],rec:0,dep:0,subv:0,recCat:{},depCat:{},pay:{},subs:{},cb:0,cbFees:0,first:null,last:null};evs.set(l.parent,e);}
    e.lines.push(l);
    if(l.iso){ if(!e.first||l.iso<e.first)e.first=l.iso; if(!e.last||l.iso>e.last)e.last=l.iso; }
    const add=(o,k,v)=>{o[k]=(o[k]||0)+v};
    const sk=l.sub||"Général";
    if(!e.subs[sk])e.subs[sk]={rec:0,dep:0};
    if(l.fdc){ const v=l.rec-l.dep; e.rec+=v; add(e.recCat,"Buvette & caisse",v); add(e.pay,"Espèces",v); e.subs[sk].rec+=v; continue; }
    if(l.rec>0){ e.rec+=l.rec; add(e.recCat,l.cat,l.rec); add(e.pay,l.pay,l.rec); e.subs[sk].rec+=l.rec; if(l.cat==="Subvention")e.subv+=l.rec; if(l.pay==="Carte bancaire")e.cb+=l.rec; }
    if(l.dep>0){ e.dep+=l.dep; add(e.depCat,l.cat,l.dep); e.subs[sk].dep+=l.dep; if(/\bcb\b/.test(strip(l.des))&&l.cat==="Frais bancaires")e.cbFees+=l.dep; }
  }
  let maxIso=null; for(const l of lines){ if(l.iso&&(!maxIso||l.iso>maxIso))maxIso=l.iso; }
  const maxYear=maxIso?+maxIso.slice(0,4):0;
  const list=[...evs.values()];
  for(const e of list){
    e.res=e.rec-e.dep; e.resHS=e.res-e.subv;
    e.upcoming=e.rec<=0.005&&e.year&&e.year>maxYear;
    e.margin=e.rec>0?e.res/e.rec:NaN;
  }
  list.sort((a,b)=>(a.first||"9")<(b.first||"9")?-1:1);
  return {lines,events:list,maxIso};
}

/* ================= stockage : Firebase ou démonstration ================= */
// Toutes les opérations en base passent par commit(ops, journal) : une liste d'opérations
// {t:"set"|"update"|"merge"|"delete", col, id, data} appliquées par lots, plus les lignes du journal.
const S={aregler:[],ready:false,user:null,role:null,droits:null,me:null,connexions:[],publicCfg:{},ecr:[],budgets:[],journal:[],membres:[],demandes:[],evenements:[],caisses:[],annonceurs:[],paramsList:[],params:{},pending:0,previsions:[],articles:[],mouvements:[],documents:[]};
let onData=()=>{};
const slug=s=>strip(s).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"sans-nom";
const resume=e=>`${fdate(e.date)} · ${e.compte==="LA"?"Livret A":"Compte courant"} · ${e.evenement} · ${e.designation} · ${(+e.recette||0)>0?"+"+fm(+e.recette):"−"+fm(+e.depense||0)}`;
const P=()=>Object.assign({fraisVirement:0.3,seuilTreso:2000,margeCible:65,recurrentes:[]},S.params);
const KEYS={ecritures:"ecr",budgets:"budgets",evenements:"evenements",caisses:"caisses",annonceurs:"annonceurs",parametres:"paramsList",journal:"journal",membres:"membres",demandes:"demandes",previsions:"previsions",articles:"articles",mouvements:"mouvements",documents:"documents"};
const isAR=e=>e&&e.statut==="aregler";
const afterData=()=>{
  S.params=S.paramsList.find(x=>x.id==="general")||{};
  // dépenses « à régler » : enregistrées mais pas encore payées, elles restent hors du cahier (opérations, soldes, bilans, exports)
  if(S.ecr!==S._ecrSeen){const all=S.ecr||[];S.aregler=all.filter(isAR);S.ecr=all.filter(e=>!isAR(e));S._ecrSeen=S.ecr;}
};
const asList=j=>Array.isArray(j)?j:j?[j]:[];

function firebaseStore(){
  firebase.initializeApp(CFG);
  const auth=firebase.auth(), db=firebase.firestore();
  try{db.enablePersistence({synchronizeTabs:true}).catch(()=>{});}catch(e){}
  const now=()=>firebase.firestore.FieldValue.serverTimestamp();
  const pend={}; let unsub=[], pendingName="", justIn=false;
  const me=()=>({uid:S.user.uid,nom:S.user.nom});
  const stop=()=>{unsub.forEach(f=>f());unsub=[];};
  const within=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej({code:"timeout"}),ms))]);
  const UA=()=>{const u=navigator.userAgent;const os=/iPhone|iPad/.test(u)?"iPhone/iPad":/Android/.test(u)?"Android":/Windows/.test(u)?"Windows":/Mac/.test(u)?"Mac":/Linux/.test(u)?"Linux":"Autre";const br=/Edg\//.test(u)?"Edge":/Firefox\//.test(u)?"Firefox":/Chrome\//.test(u)?"Chrome":/Safari\//.test(u)?"Safari":"Navigateur";return `${br} · ${os}${matchMedia("(display-mode: standalone)").matches?" · application installée":""}`;};
  function logCx(u,ev,statut){
    // journal des connexions : ajout seulement, lu par l'administrateur
    try{db.collection("connexions").add({uid:u.uid,email:u.email||"",nom:S.user?S.user.nom:(u.displayName||u.email||""),ev,statut:statut||"",ua:UA(),at:now()}).catch(()=>{});}catch(e){}
  }
  async function role(u){
    // la fiche du membre est gardée sur l'appareil pour pouvoir ouvrir l'application hors connexion
    const key="cahier-membre-"+u.uid; let cached=null; try{cached=JSON.parse(localStorage.getItem(key)||"null");}catch(e){}
    const keep=m=>{try{if(m)localStorage.setItem(key,JSON.stringify(m));else localStorage.removeItem(key);}catch(e){}return m;};
    let d;
    try{d=await within(db.doc("membres/"+u.uid).get(),8000);}catch(e){return cached;}
    if(d.exists){
      const m=d.data();
      // ancien trésorier principal (désigné dans les règles) : devient administrateur
      if(m.role==="tresorier"||m.role==="stock"||m.role==="lecteur"){try{await within(db.doc("membres/"+u.uid).set({role:"admin"},{merge:true}),6000);m.role="admin";}catch(e){}}
      return keep({email:m.email,nom:m.nom,role:m.role,fonction:m.fonction||"",droits:m.droits||null});
    }
    if(!navigator.onLine) return cached;
    // le premier administrateur est désigné par son identifiant dans les règles de sécurité
    try{await within(db.doc("membres/"+u.uid).set({email:u.email,nom:S.user.nom,role:"admin",fonction:"",at:now()}),8000);return keep({email:u.email,nom:S.user.nom,role:"admin"});}catch(e){}
    try{
      const dm=await within(db.doc("demandes/"+u.uid).get(),8000);
      if(!dm.exists){
        await within(db.doc("demandes/"+u.uid).set({email:u.email,nom:S.user.nom,at:now()}),8000);
        logCx(u,"demande d'accès","en attente");
        try{const pc=await within(db.doc("public/config").get(),6000);const url=pc.exists&&pc.data().notifUrl;
          if(url)await notifyAdmin(url,`Demande d'accès : ${S.user.nom}`,`${S.user.nom} (${u.email}) demande l'accès au cahier des comptes${ASSO?" de "+ASSO:""}.\n\nPour valider et choisir ses droits : ${location.origin+location.pathname}#reglages`);}catch(e){}
      }
    }catch(e){}
    return keep(null);
  }
  function listen(){
    const err=e=>flash("Lecture impossible : "+fbErr(e),true);
    const col=(q,key,count)=>unsub.push(q.onSnapshot({includeMetadataChanges:true},s=>{
      S[key]=s.docs.map(d=>Object.assign({id:d.id},d.data()));
      if(count){pend[key]=s.docs.filter(d=>d.metadata.hasPendingWrites).length;S.pending=Object.values(pend).reduce((a,b)=>a+b,0);}
      afterData();onData();
    },err));
    for(const c of ["ecritures","budgets","evenements","caisses","annonceurs","parametres","previsions","articles","mouvements","documents"]) col(db.collection(c),KEYS[c],true);
    col(db.collection("journal").orderBy("at","desc").limit(1000),"journal",false);
    if(S.role==="admin"){col(db.collection("membres"),"membres",true);col(db.collection("demandes"),"demandes",false);col(db.collection("connexions").orderBy("at","desc").limit(500),"connexions",false);
      unsub.push(db.doc("public/config").onSnapshot(d=>{S.publicCfg=d.exists?d.data():{};onData();},()=>{}));}
  }
  auth.onAuthStateChanged(async u=>{
    stop(); Object.assign(S,{droits:null,me:null,connexions:[],publicCfg:{},ecr:[],budgets:[],journal:[],membres:[],demandes:[],evenements:[],caisses:[],annonceurs:[],paramsList:[],params:{},role:null,pending:0,previsions:[],articles:[],mouvements:[],documents:[]});
    if(!u){S.user=null;S.ready=true;onData();return;}
    S.user={uid:u.uid,email:u.email,nom:pendingName||u.displayName||u.email};
    const m=await role(u); S.me=m; if(m&&m.nom)S.user.nom=m.nom; S.role=m?m.role:null; S.droits=droitsOf(m); S.ready=true; onData();
    if(m){
      // une ligne par connexion, et au plus une « ouverture » par appareil toutes les 30 minutes
      const k="cahier-cx-"+u.uid, last=+(localStorage.getItem(k)||0);
      if(justIn||Date.now()-last>30*60000){logCx(u,justIn?"connexion":"ouverture",ROLE_LBL[m.role]||m.role);try{localStorage.setItem(k,String(Date.now()));}catch(e){}}
      justIn=false; listen();
    }
  });
  const newId=c=>db.collection(c).doc().id;
  async function commit(ops,journal){
    const jl=asList(journal).map(j=>({t:"set",col:"journal",id:newId("journal"),data:{at:now(),uid:S.user.uid,nom:S.user.nom,action:j.action,texte:String(j.texte).slice(0,1500)}}));
    const all=ops.concat(jl), ps=[];
    for(let i=0;i<all.length;i+=450){
      const b=db.batch();
      for(const o of all.slice(i,i+450)){
        const ref=o.id?db.collection(o.col).doc(o.id):db.collection(o.col).doc();
        const data=Object.assign({},o.data||{});
        if(o.col==="ecritures"){ if(o.t==="set")Object.assign(data,{creeLe:now(),creePar:me()}); else if(o.t==="update")Object.assign(data,{modifieLe:now(),modifiePar:me()}); }
        if(o.t==="delete")b.delete(ref); else if(o.t==="update")b.update(ref,data); else if(o.t==="merge")b.set(ref,data,{merge:true}); else b.set(ref,data);
      }
      ps.push(b.commit());
    }
    const done=Promise.all(ps);
    // hors connexion, Firestore applique la modification sur l'appareil et l'envoie au retour du réseau
    if(!navigator.onLine){done.catch(e=>flash(fbErr(e),true));return;}
    await done;
  }
  return {
    now, newId, commit,
    signIn:(m,p)=>{justIn=true;return auth.signInWithEmailAndPassword(m,p);},
    async signUp(nom,m,p){pendingName=nom;justIn=true;const c=await auth.createUserWithEmailAndPassword(m,p);try{await c.user.updateProfile({displayName:nom});}catch(e){}},
    reset:m=>auth.sendPasswordResetEmail(m),
    async signOut(){const u=auth.currentUser;if(u&&S.role){logCx(u,"déconnexion","");await new Promise(r=>setTimeout(r,300));}try{localStorage.removeItem("cahier-cx-"+(u&&u.uid));}catch(e){}return auth.signOut();}
  };
}

function demoStore(){
  const KEY="cahier-comptes-demo-v2", LIST=["ecr","budgets","journal","evenements","caisses","annonceurs","paramsList","previsions","articles","mouvements","documents"];
  let D={};
  try{D=JSON.parse(localStorage.getItem(KEY)||"{}")||{};}catch(e){D={};}
  for(const k of LIST) if(!Array.isArray(D[k]))D[k]=[];
  const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36);
  const sync=()=>{try{localStorage.setItem(KEY,JSON.stringify(D));}catch(e){} for(const k of LIST)S[k]=D[k].slice(); S.journal=D.journal.slice(0,300); afterData(); onData();};
  S.user={uid:"demo",email:"",nom:"Démonstration"};S.role="admin";S.me={role:"admin"};S.droits=droitsOf(S.me);S.ready=true;
  setTimeout(sync,0);
  return {
    now:()=>new Date().toISOString(), newId:()=>uid(),
    async commit(ops,journal){
      for(const o of ops){
        const k=KEYS[o.col]; if(!k||!D[k])continue;
        const arr=D[k], i=o.id?arr.findIndex(x=>x.id===o.id):-1;
        if(o.t==="delete"){if(i>=0)arr.splice(i,1);}
        else if(o.t==="update"){if(i>=0)arr[i]=Object.assign({},arr[i],o.data);}
        else if(o.t==="merge"){if(i>=0)arr[i]=Object.assign({},arr[i],o.data);else arr.push(Object.assign({},o.data,{id:o.id||uid()}));}
        else{const v=Object.assign({},o.data,{id:o.id||uid()});if(i>=0)arr[i]=v;else arr.push(v);}
      }
      for(const j of asList(journal)) D.journal.unshift({id:uid(),at:new Date().toISOString(),nom:"Démonstration",action:j.action,texte:String(j.texte).slice(0,1500)});
      D.journal=D.journal.slice(0,1000); sync();
    },
    signIn:async()=>{},signUp:async()=>{},reset:async()=>{},
    signOut:async()=>{flash("En mode démonstration, il n'y a pas de compte à déconnecter.");}
  };
}

/* ================= état d'affichage ================= */
let store, M=build([]), season="all", curEv=null, curFam=null, editing=null, pendingImport=null;
const SEL=new Set(); let lastPick=null, shownIds=[];
// droits par domaine : "w" écriture, "r" lecture
function droitsOf(m){
  if(!m)return null;
  if(m.role==="admin"||m.role==="tresorier")return {compta:"w",stock:"w",encarts:"w",docs:"w"};
  if(m.role==="stock")return {compta:"r",stock:"w",encarts:"r",docs:"r"};
  return Object.assign({compta:"r",stock:"r",encarts:"r",docs:"r"},m.droits||{});
}
const dw=k=>!!(S.droits&&S.droits[k]==="w");
const canWrite=()=>dw("compta"), canStock=()=>dw("stock"), canEnc=()=>dw("encarts"), canDoc=()=>dw("docs"), isAdmin=()=>S.role==="admin";
const ROLE_LBL={admin:"administrateur",tresorier:"trésorier",bureau:"membre du bureau",stock:"gestionnaire de stock",lecteur:"lecteur"};
function notifyAdmin(url,sujet,texte){return fetch(url,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({sujet,texte})}).catch(()=>{});}
const seasonsOf=()=>[...new Set(M.events.map(e=>e.year).filter(Boolean))].sort();
const inSeason=e=>season==="all"||e.year===+season;
const lineInSeason=l=>season==="all"||l.year===+season;
const sumOf=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const dec=v=>v?String(round2(+v)).replace(".",","):"";
function flash(t,err){const f=$("flash");if(!f)return;f.textContent=t||"";f.hidden=!t;f.classList.toggle("err",!!err);if(t&&!err){clearTimeout(flash.t);flash.t=setTimeout(()=>{f.hidden=true;},8000);}}
const fbErr=e=>({"auth/invalid-credential":"E-mail ou mot de passe incorrect.","auth/wrong-password":"E-mail ou mot de passe incorrect.","auth/user-not-found":"Aucun compte avec cette adresse.","auth/email-already-in-use":"Un compte existe déjà avec cette adresse.","auth/weak-password":"Mot de passe trop court (6 caractères minimum).","auth/invalid-email":"Adresse e-mail invalide.","auth/too-many-requests":"Trop d'essais. Réessayez dans quelques minutes.","auth/network-request-failed":"Connexion Internet indisponible.","permission-denied":"Action refusée : votre compte n'a pas ce droit.","unavailable":"Service injoignable : vérifiez la connexion.","timeout":"Le serveur ne répond pas : vérifiez la connexion."}[e&&e.code]||(e&&e.message)||"Erreur inconnue.");
async function run(p,okMsg){try{await p;if(okMsg)flash(okMsg+(navigator.onLine||DEMO?"":" Hors connexion : envoi automatique au retour du réseau."));return true;}catch(e){flash(fbErr(e),true);return false;}}
function ask(text,yes){return new Promise(res=>{$("cText").textContent=text;$("cYes").textContent=yes||"Confirmer";const d=$("dlgC");const done=v=>{d.close();$("fC").onsubmit=null;$("cNo").onclick=null;res(v);};$("fC").onsubmit=e=>{e.preventDefault();done(true);};$("cNo").onclick=()=>done(false);d.showModal();});}
function opNewEcr(data,i){return {t:"set",col:"ecritures",id:store.newId("ecritures"),data:Object.assign({compte:"CC",date:today(),evenement:"",designation:"",recette:0,depense:0,type:"",commentaire:"",pointe:false,poste:""},data,{ordre:Date.now()+(i||0)})};}
const addMonth=(ym,n)=>{let [y,m]=ym.split("-").map(Number);m+=n;y+=Math.floor((m-1)/12);m=((m-1)%12+12)%12+1;return y+"-"+String(m).padStart(2,"0");};
const ymOf=v=>{if(v==null||v==="")return null;const s=String(v).trim();let m=/^(\d{4})-(\d{1,2})/.exec(s);if(m)return m[1]+"-"+m[2].padStart(2,"0");m=/^(\d{1,2})\/(\d{4})$/.exec(s);if(m)return m[2]+"-"+m[1].padStart(2,"0");const d=parseDate(v);return d?d.slice(0,7):null;};
const MOIS=["janv.","févr.","mars","avr.","mai","juin","juil.","août","sept.","oct.","nov.","déc."];
const monthLabel=ym=>{if(!ym)return "·";const [y,m]=ym.split("-");return (MOIS[+m-1]||m)+" "+y;};
const TYPES=["Virement","Prélevement","Cheques","Dépôt","CB","Retrait","Espece","SEPA","Autre"];
function typeOptions(cur){const l=TYPES.slice();if(cur&&!l.includes(cur))l.push(cur);return l.map(v=>`<option ${v===cur?"selected":""}>${esc(v)}</option>`).join("");}
function posteOptions(auto,cur){
  const o=v=>`<option value="${esc(v)}" ${v===cur?"selected":""}>${esc(v)}</option>`;
  return `<option value="" ${!cur?"selected":""}>Automatique${auto?" : "+esc(auto):""}</option><optgroup label="Recettes">${POSTES_REC.map(o).join("")}</optgroup><optgroup label="Dépenses">${POSTES_DEP.map(o).join("")}</optgroup><optgroup label="Cas particuliers">${POSTES_SPE.map(o).join("")}</optgroup>`;
}
const normEv=s=>String(s||"").replace(/\s+/g," ").trim().toUpperCase();
const HORS_RE=/^(AUTRE|TRANSFERT COMPTE|REUNION AG|INVESTISSEMENT \d{4})$/;
function evList(){
  const map=new Map();
  for(const m of S.evenements){const n=eventKey(m.nom).parent;if(n)map.set(n,{name:n,managed:m,ev:null});}
  for(const e of M.events){const x=map.get(e.name)||{name:e.name,managed:null,ev:null};x.ev=e;map.set(e.name,x);}
  return [...map.values()];
}
// Date de référence d'un événement : début saisi, sinon le jour qui concentre le plus d'opérations (les acomptes versés des mois avant ne comptent pas plus que le jour J).
function evDate(x){
  if(x.managed&&x.managed.debut)return x.managed.debut;
  return peakDate(x.ev);
}
function peakDate(e){
  if(!e||!e.lines.length)return "";
  const n={}; let best="",bn=0;
  for(const l of e.lines){if(!l.iso)continue;n[l.iso]=(n[l.iso]||0)+1;if(n[l.iso]>bn||(n[l.iso]===bn&&l.iso>best)){best=l.iso;bn=n[l.iso];}}
  return best;
}
const evSortKey=x=>evDate(x)||(yearOf(x.name)?yearOf(x.name)+"-12-31":"9999");
// date saisie qui est en fait celle du premier acompte (reprise automatique du cahier)
// le jour J estimé n'est utilisable que s'il tombe dans l'année du nom (sinon ce ne sont que des acomptes)
const peakOk=x=>{const p=peakDate(x.ev),y=yearOf(x.name);return !!p&&(!y||+p.slice(0,4)===y);};
const dateSuspecte=x=>{const m=x.managed,e=x.ev;if(!m||!m.debut)return false;const y=yearOf(x.name);if(y&&+m.debut.slice(0,4)<y)return true;if(!e||m.debut!==e.first)return false;const p=peakDate(e);return !!p&&Math.abs(Date.parse(p)-Date.parse(m.debut))>45*864e5;};
const isOpen=x=>!!(x.managed&&x.managed.statut!=="clos");
// 19.7 : rubriques permanentes (fonctionnement, adhésions…) : ni date ni budget à réclamer
const evPerma=n=>/^(FONCTIONNEMENT|FRAIS|ADH[EÉ]SIONS?|COTISATIONS?|ADMIN|HORS|AUTRE|G[EÉ]N[EÉ]RAL|DIVERS)/i.test(String(n||""));
function eventOptions(cur,date){
  const yr=String(date||today()).slice(0,4), vals=new Set();
  const o=(v,l)=>{vals.add(v);return `<option value="${esc(v)}">${esc(l||v)}</option>`;};
  const all=evList(), open=all.filter(isOpen).sort((a,b)=>String(a.managed.debut||a.name).localeCompare(String(b.managed.debut||b.name)));
  let h="";
  if(open.length) h+=`<optgroup label="Événements en cours">${open.map(x=>o(x.name)+(x.managed.sous||[]).map(s=>o(x.name+" - "+s,"↳ "+x.name+" - "+s)).join("")).join("")}</optgroup>`;
  h+=`<optgroup label="Hors événement">${["AUTRE","INVESTISSEMENT "+yr,"REUNION AG","TRANSFERT COMPTE"].map(v=>o(v)).join("")}</optgroup>`;
  const others=all.filter(x=>!isOpen(x)&&!HORS_RE.test(x.name)).sort((a,b)=>((b.ev&&b.ev.last)||"").localeCompare((a.ev&&a.ev.last)||""));
  if(others.length) h+=`<optgroup label="Clos ou non listés">${others.map(x=>o(x.name)).join("")}</optgroup>`;
  const c=normEv(cur);
  let top=`<option value="">Choisir un événement…</option>`;
  if(c&&!vals.has(c)) top+=`<option value="${esc(c)}">${esc(c)}</option>`;
  return top+h+(canWrite()?`<option value="__new">+ Créer un événement…</option>`:"");
}
function setEv(sel,cur,date){sel.innerHTML=eventOptions(cur,date);sel.value=normEv(cur);if(sel.value!==normEv(cur))sel.value="";sel.dataset.prev=sel.value;}

/* ================= rendus ================= */
function hbars(el,obj,kind){
  const items=Object.entries(obj).filter(([,v])=>Math.abs(v)>0.005).sort((a,b)=>b[1]-a[1]);
  const max=Math.max(1,...items.map(([,v])=>Math.abs(v))), tot=items.reduce((s,[,v])=>s+v,0);
  el.innerHTML=items.length?items.map(([k,v])=>`<div class="lbl">${esc(k)}</div><div class="track"><div class="fill ${kind||""}" style="width:${Math.max(0,v)/max*100}%"></div></div><div class="val num">${fm(v)}${tot>0?` <span class="muted small">${pct(v/tot)}</span>`:""}</div>`).join(""):`<div class="muted">Aucune opération.</div>`;
}
function statusPill(e){
  if(e.upcoming)return `<span class="pill neutral">À venir</span>`;
  if(e.res>0.005)return `<span class="pill good">Bénéficiaire</span>`;
  if(e.res<-0.005)return `<span class="pill bad">Déficitaire</span>`;
  return `<span class="pill neutral">À l'équilibre</span>`;
}
function linesTable(ls,opt){
  opt=opt||{}; const w=canWrite(), sel=!!opt.sel&&w;
  const head=`<thead><tr>${sel?`<th class="sel"><input type="checkbox" id="selAll" aria-label="Tout sélectionner"></th>`:""}${opt.check?"<th>Vérifié</th>":""}<th></th><th>Date</th><th>Événement</th><th>Intitulé</th><th>Catégorie</th><th class="r">Recette</th><th class="r">Dépense</th><th>Paiement</th><th>Commentaire</th>${opt.check?"":"<th>Vérifié</th>"}${w?"<th></th>":""}</tr></thead>`;
  const JOURS=["Dimanche","Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"], MOISL=["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
  const dayLbl=iso=>{if(!iso)return "Sans date";const d=new Date(iso+"T12:00:00");return `${JOURS[d.getDay()]} ${d.getDate()} ${MOISL[d.getMonth()]} ${d.getFullYear()}`;};
  const ncol=13; let lastDay=null; const dayTot={}, dayN={}; if(opt.group)for(const l of ls){const k=l.iso||"";dayTot[k]=(dayTot[k]||0)+l.rec-l.dep;dayN[k]=(dayN[k]||0)+1;}
  if(opt.lim)ls=ls.slice(0,opt.lim);
  const rows=ls.map(l=>{
    let dh=""; if(opt.group&&(l.iso||"")!==lastDay){lastDay=l.iso||"";dh=`<tr class="dayh"><td colspan="${ncol}"><span>${esc(dayLbl(l.iso))}</span>${dayN[lastDay]>1?`<span class="num">${sg(dayTot[lastDay])}</span>`:""}</td></tr>`;}
    const u=/https?:\/\/\S+/.exec(l.com);
    const com=u?(esc(l.com.replace(u[0],"").replace(/[:\s]+$/,""))+` <a href="${esc(u[0])}" target="_blank" rel="noopener">pièce</a>`):esc(l.com);
    const chk=opt.check?`<td class="c-ptc"><input type="checkbox" data-pt="${esc(l.id)}" ${l.pointe?"checked":""} ${w?"":"disabled"} aria-label="Vu en banque"></td>`:"";
    const s=sel?`<td class="sel"><input type="checkbox" data-sel="${esc(l.id)}" ${SEL.has(l.id)?"checked":""} aria-label="Sélectionner"></td>`:"";
    return dh+`<tr class="lr ${sel&&SEL.has(l.id)?"picked":""}" data-row="${esc(l.id)}">${s}${chk}<td class="c-ic"><span class="io ${l.rec?"in":"out"}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${l.rec?"M17 7L7 17M7 9v8h8":"M7 17L17 7M9 7h8v8"}"/></svg></span></td><td class="num c-date">${fdate(l.iso)}</td><td class="small c-evt">${l.acc==="LA"?"Livret A · ":""}${esc(l.evt.trim())}</td><td class="c-des">${esc(l.des)}${l.pieces?(l.pieces[0].u?`<a class="pc" href="${esc(l.pieces[0].u)}" target="_blank" rel="noopener" title="${esc(l.pieces.map(d=>d.n).join(", "))}">${ICON_CLIP}${l.pieces.length>1?`<span class="small muted">${l.pieces.length}</span>`:""}</a>`:ICON_CLIP):""}</td><td class="small c-cat ${l.poste?"":"muted"}">${esc(l.cat)}</td><td class="r num pos c-rec">${l.rec?fm(l.rec):""}</td><td class="r num neg c-dep">${l.dep?fm(l.dep):""}</td><td class="small c-type">${esc(l.type)}</td><td class="small muted c-com">${com}</td>${opt.check?"":`<td class="small c-pt">${w?`<label class="ptlab"><input type="checkbox" data-pt="${esc(l.id)}" ${l.pointe?"checked":""}><span>Vérifiée</span></label>${sansPj(l)?`<button type="button" class="mini nopj" data-nopj="${esc(l.id)}">Pas de justificatif</button>`:""}`:(l.pointe?"✓ vérifiée":"")}</td>`}${w?`<td class="c-act"><button type="button" class="mini" data-edit="${esc(l.id)}">Modifier</button></td>`:""}</tr>`;
  }).join("");
  return head+`<tbody>${rows||`<tr><td colspan="13" class="muted">Aucune opération.</td></tr>`}</tbody>`;
}
function renderSynthese(){
  const cc=M.lines.filter(l=>l.acc==="CC").reduce((s,l)=>s+l.rec-l.dep,0), la=M.lines.filter(l=>l.acc==="LA").reduce((s,l)=>s+l.rec-l.dep,0);
  $("treso").innerHTML=`
    <div class="tile acc"><h3>Trésorerie totale</h3><div class="v">${fm(cc+la)}</div><div class="s">au ${fdate(M.maxIso)}</div></div>
    <div class="tile"><h3>Compte courant</h3><div class="v">${fm(cc)}</div><div class="s">${M.lines.filter(l=>l.acc==="CC").length} opérations</div></div>
    <div class="tile"><h3>Livret A</h3><div class="v">${fm(la)}</div><div class="s">${M.lines.filter(l=>l.acc==="LA").length} opérations</div></div>`;
  const ys=seasonsOf();
  $("seasons").innerHTML=[["all","Toutes les saisons"],...ys.map(y=>[String(y),String(y)])].map(([v,t])=>`<button type="button" class="chip ${season===v?"on":""}" data-s="${v}">${t}</button>`).join("");
  const evs=M.events.filter(inSeason), done=evs.filter(e=>!e.upcoming);
  const resEv=done.reduce((s,e)=>s+e.res,0), subv=done.reduce((s,e)=>s+e.subv,0);
  const other=M.lines.filter(l=>(l.kind==="fonct"||l.kind==="invest")&&lineInSeason(l));
  const fon=other.filter(l=>l.kind==="fonct").reduce((s,l)=>s+l.rec-l.dep,0), inv=other.filter(l=>l.kind==="invest").reduce((s,l)=>s+l.rec-l.dep,0);
  const up=evs.filter(e=>e.upcoming).reduce((s,e)=>s+e.res,0), tot=resEv+fon+inv+up;
  $("seasonTiles").innerHTML=`
    <div class="tile ${resEv>=0?"good":"bad"}"><h3>Bilan des événements</h3><div class="v ${cls(resEv)}">${sg(resEv)}</div><div class="s">${done.length} événement(s) · ${sg(resEv-subv)} hors subvention</div></div>
    <div class="tile"><h3>Fonctionnement</h3><div class="v ${cls(fon)}">${sg(fon)}</div><div class="s">banque, assurance, AG, intérêts</div></div>
    <div class="tile"><h3>Investissements</h3><div class="v ${cls(inv)}">${sg(inv)}</div><div class="s">matériel durable</div></div>
    <div class="tile ${tot>=0?"good":"bad"}"><h3>Résultat ${season==="all"?"cumulé":"saison "+season}</h3><div class="v ${cls(tot)}">${sg(tot)}</div><div class="s">${Math.abs(up)>0.005?"dont "+sg(up)+" d'acomptes sur événements à venir":"événements + fonctionnement + investissements"}</div></div>`;
  const sorted=[...evs].sort((a,b)=>b.res-a.res), max=Math.max(1,...sorted.map(e=>Math.abs(e.res)));
  $("evBars").innerHTML=sorted.map(e=>`<button type="button" class="lbl" data-ev="${esc(e.name)}">${esc(e.name)}</button><div class="track"><div class="bar ${e.res>=0?"p":"n"}" style="width:${Math.abs(e.res)/max*50}%"></div></div><div class="val num ${cls(e.res)}">${sg(e.res).replace(/,\d\d/,"")}</div>`).join("")||`<div class="muted">Aucun événement sur cette saison.</div>`;
  $("evTable").innerHTML=`<thead><tr><th>Événement</th><th>Période</th><th class="r">Recettes</th><th class="r">Dépenses</th><th class="r">Résultat</th><th class="r">Marge</th><th class="r">Hors subvention</th><th>État</th></tr></thead><tbody>`+
    evs.map(e=>`<tr class="click" data-ev="${esc(e.name)}"><td><b>${esc(e.name)}</b></td><td class="num small muted">${fdate(e.first)} → ${fdate(e.last)}</td><td class="r num">${fm(e.rec)}</td><td class="r num">${fm(e.dep)}</td><td class="r num ${cls(e.res)}"><b>${sg(e.res)}</b></td><td class="r num">${pct(e.margin)}</td><td class="r num ${cls(e.resHS)}">${e.subv>0?sg(e.resHS):"·"}</td><td>${statusPill(e)}</td></tr>`).join("")+
    `<tr class="total"><td>Total</td><td></td><td class="r num">${fm(evs.reduce((s,e)=>s+e.rec,0))}</td><td class="r num">${fm(evs.reduce((s,e)=>s+e.dep,0))}</td><td class="r num ${cls(resEv+up)}">${sg(resEv+up)}</td><td></td><td class="r num">${sg(resEv+up-subv)}</td><td></td></tr></tbody>`;
  $("insights").innerHTML=insights(evs).map(t=>`<li>${t}</li>`).join("")||`<li class="muted">Rien à signaler.</li>`;
  renderTresoChart();
}
function families(){
  const f=new Map();
  for(const e of M.events){ if(!f.has(e.family))f.set(e.family,[]); f.get(e.family).push(e); }
  for(const a of f.values())a.sort((x,y)=>(x.year||0)-(y.year||0));
  return f;
}
function insights(evs){
  const out=[], b=s=>`<b>${esc(s)}</b>`, done=evs.filter(e=>!e.upcoming);
  const def=done.filter(e=>e.res<-0.005).sort((a,c)=>a.res-c.res);
  if(def.length) out.push(`Événements déficitaires : ${def.map(e=>`${b(e.name)} (${sg(e.res)})`).join(", ")}.`);
  const best=[...done].sort((a,c)=>c.res-a.res)[0];
  if(best&&best.res>0) out.push(`Meilleur contributeur : ${b(best.name)} avec ${sg(best.res)}, soit ${pct(best.margin)} de marge sur ${fm(best.rec)} de recettes.`);
  for(const [,eds] of families()){
    const ed=eds.filter(e=>!e.upcoming&&inSeason(e)); if(!ed.length)continue;
    const cur=ed[ed.length-1], prev=eds.filter(e=>!e.upcoming&&e.year<cur.year).pop(); if(!prev)continue;
    const cats=new Set([...Object.keys(cur.depCat),...Object.keys(prev.depCat)]);
    const mv=[...cats].map(c=>[c,(cur.depCat[c]||0)-(prev.depCat[c]||0)]).sort((x,y)=>Math.abs(y[1])-Math.abs(x[1]))[0];
    out.push(`${b(cur.name)} : résultat ${sg(cur.res)} contre ${sg(prev.res)} pour ${esc(prev.name)} (${sg(cur.res-prev.res)}). Recettes ${sg(cur.rec-prev.rec)}, dépenses ${sg(cur.dep-prev.dep)}${mv&&Math.abs(mv[1])>1?` ; plus forte variation de dépense : ${esc(mv[0])} (${sg(mv[1])})`:""}.`);
  }
  const sub=done.filter(e=>e.subv>0&&e.res>0&&e.resHS<0);
  if(sub.length) out.push(`Bénéficiaires uniquement grâce à la subvention : ${sub.map(e=>`${b(e.name)} (${sg(e.resHS)} sans elle)`).join(", ")}.`);
  for(const bg of S.budgets){const e=M.events.find(x=>x.name===eventKey(bg.evenement).parent); if(e&&inSeason(e)&&e.dep>bg.depenses+0.005) out.push(`${b(e.name)} dépasse son budget de dépenses de ${fm(e.dep-bg.depenses)} (${fm(e.dep)} pour ${fm(bg.depenses)} prévus).`);}
  const fees=M.lines.filter(l=>l.cat==="Frais bancaires"&&l.kind!=="interne"&&lineInSeason(l)), ft=fees.reduce((s,l)=>s+l.dep,0);
  const cb=done.reduce((s,e)=>s+e.cb,0), cbf=done.reduce((s,e)=>s+e.cbFees,0);
  if(ft>0) out.push(`Frais bancaires : ${b(fm(ft))} sur ${fees.length} opérations${cb>0?`, dont ${fm(cbf)} de commissions carte pour ${fm(cb)} encaissés (${(cbf/cb*100).toFixed(2).replace(".",",")} %)`:""}.`);
  const dep={}; for(const e of done)for(const [k,v] of Object.entries(e.depCat))dep[k]=(dep[k]||0)+v;
  const top=Object.entries(dep).sort((a,c)=>c[1]-a[1]).slice(0,3), td=Object.values(dep).reduce((s,v)=>s+v,0);
  if(top.length) out.push(`Trois premiers postes de dépense : ${top.map(([k,v])=>`${esc(k)} ${fm0(v)} (${pct(v/td)})`).join(", ")}.`);
  const up=evs.filter(e=>e.upcoming);
  if(up.length) out.push(`Acomptes déjà versés pour ${up.map(e=>`${b(e.name)} (${fm(e.dep)})`).join(", ")} : ils pèsent sur la trésorerie actuelle sans recette en face.`);
  if(S.previsions.length){const pj=projection(), bl=pj.rows.find(x=>x.solde<pj.seuil);if(bl)out.push(`Trésorerie prévisionnelle : elle descendrait à ${b(fm(bl.solde))} en ${monthLabel(bl.ym)}, sous le seuil d'alerte de ${fm(pj.seuil)}. Voir l'onglet Prévisionnel.`);}
  return out;
}
function tresoSvg(until){
  const ls=M.lines.filter(l=>l.iso&&(!until||l.iso<=until));
  if(ls.length<2)return "";
  const pts=[];let c=0;
  for(const l of ls){c+=l.rec-l.dep;const t=Date.parse(l.iso);if(pts.length&&pts[pts.length-1][0]===t)pts[pts.length-1][1]=c;else pts.push([t,c]);}
  const W=900,H=230,L=56,R=70,T=14,B=24, t0=pts[0][0], t1=pts[pts.length-1][0];
  const vmax=Math.max(...pts.map(p=>p[1])), step=vmax>25000?10000:vmax>10000?5000:vmax>2500?1000:500, top=Math.ceil(Math.max(vmax,1)/step)*step;
  const x=t=>L+(t-t0)/(t1-t0||1)*(W-L-R), y=v=>T+(1-Math.max(0,v)/top)*(H-T-B);
  let d="";pts.forEach((p,i)=>{d+=(i?"L":"M")+x(p[0]).toFixed(1)+" "+y(i?pts[i-1][1]:p[1]).toFixed(1)+"L"+x(p[0]).toFixed(1)+" "+y(p[1]).toFixed(1);});
  const area=d+`L${x(t1).toFixed(1)} ${y(0)}L${x(t0).toFixed(1)} ${y(0)}Z`;
  let g="";for(let v=0;v<=top+1;v+=step)g+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end">${fm0(v)}</text>`;
  for(let yr=new Date(t0).getUTCFullYear()+1;yr<=new Date(t1).getUTCFullYear();yr++){const tx=Date.UTC(yr,0,1);g+=`<line x1="${x(tx)}" x2="${x(tx)}" y1="${T}" y2="${H-B}" stroke="var(--line)" stroke-dasharray="3 3"/><text x="${x(tx)+4}" y="${H-8}">${yr}</text>`;}
  const last=pts[pts.length-1];
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Courbe de la trésorerie totale">${g}<path d="${area}" fill="var(--accent)" opacity=".12"/><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/><circle cx="${x(last[0])}" cy="${y(last[1])}" r="4" fill="var(--accent)"/><text x="${x(last[0])+8}" y="${y(last[1])+4}" style="fill:var(--ink);font-weight:600">${fm0(last[1])}</text></svg>`;
}
function renderTresoChart(){$("tresoChart").innerHTML=tresoSvg()||`<p class="muted">Pas assez d'opérations datées.</p>`;}
function renderEvent(){
  const sel=$("evSel");
  sel.innerHTML=[...M.events].reverse().map(e=>`<option value="${esc(e.name)}">${esc(e.name)}</option>`).join("");
  if(!curEv||!M.events.some(e=>e.name===curEv)){const c=M.events.filter(e=>!e.upcoming);curEv=(c[c.length-1]||M.events[0]||{}).name;}
  const e=M.events.find(x=>x.name===curEv); renderAR($("arEv"),curEv||"__none");
  if(!e){["evTiles","evRec","evDep","evPay","evSubs","evRatios","evLines","evStatus","evStory"].forEach(i=>$(i).innerHTML="");$("caisseCard").hidden=true;return;}
  sel.value=curEv;
  const bg=S.budgets.find(b=>eventKey(b.evenement).parent===e.name);
  $("evStatus").innerHTML=statusPill(e)+` <span class="muted small">${e.lines.length} opérations, du ${fdate(e.first)} au ${fdate(e.last)}</span>`;
  $("evStory").innerHTML=evStory(e);
  $("evTiles").innerHTML=`
    <div class="tile"><h3>Recettes</h3><div class="v">${fm(e.rec)}</div><div class="s">${bg?"prévu "+fm(bg.recettes):"hors fond de caisse"}</div></div>
    <div class="tile"><h3>Dépenses</h3><div class="v">${fm(e.dep)}</div><div class="s">${bg?"prévu "+fm(bg.depenses):"hors fond de caisse"}</div></div>
    <div class="tile ${e.res>=0?"good":"bad"}"><h3>Résultat</h3><div class="v ${cls(e.res)}">${sg(e.res)}</div><div class="s">marge ${pct(e.margin)}${bg?" · prévu "+sg(bg.recettes-bg.depenses):""}</div></div>
    ${e.subv>0?`<div class="tile ${e.resHS>=0?"good":"bad"}"><h3>Hors subvention</h3><div class="v ${cls(e.resHS)}">${sg(e.resHS)}</div><div class="s">subvention ${fm(e.subv)}</div></div>`:""}`;
  hbars($("evRec"),e.recCat,"g"); hbars($("evDep"),e.depCat,"b"); hbars($("evPay"),e.pay,"");
  const R=k=>e.recCat[k]||0, D=k=>e.depCat[k]||0, rows=[];
  const ratio=(lbl,rec,dep,costOnly)=>{ if((rec>0&&dep>0)||(costOnly&&dep>0)) rows.push(`<tr><td>${lbl}</td><td class="r num">${fm(rec)}</td><td class="r num">${fm(dep)}</td><td class="r num ${cls(rec-dep)}">${sg(rec-dep)}</td><td class="r num">${rec>0?pct(dep/rec):"n/a"}</td></tr>`); };
  ratio("Buvette : caisse / boissons",R("Buvette & caisse"),D("Boissons"));
  ratio("Repas : réservations / traiteur, boulangerie",R("Réservations (repas, emplacements)"),D("Traiteur & repas")+D("Boulangerie & desserts"));
  ratio("Goodies & textile : ventes / achats",R("Goodies & textile"),D("Goodies & textile"));
  ratio("Encarts & tour du village / impression",R("Encarts publicitaires")+R("Tour du village"),D("Impression & communication"));
  ratio("Animation, droits d'auteur (coût sec)",0,D("Animation & spectacle")+D("Droits d'auteur (SACEM, SPRE)"),true);
  ratio("Carte bancaire : encaissements / commissions",e.cb,e.cbFees);
  $("evRatios").innerHTML=`<thead><tr><th>Activité</th><th class="r">Recettes</th><th class="r">Coûts</th><th class="r">Solde</th><th class="r">Coût / recette</th></tr></thead><tbody>${rows.join("")||`<tr><td colspan="5" class="muted">Pas assez d'opérations.</td></tr>`}</tbody>`;
  const subs=Object.entries(e.subs);
  $("evSubs").innerHTML=subs.length>1?`<h3 style="margin:8px 0 6px">Sous-rubriques</h3><div class="scroll"><table><thead><tr><th>Rubrique</th><th class="r">Recettes</th><th class="r">Dépenses</th><th class="r">Résultat</th></tr></thead><tbody>${subs.map(([k,v])=>`<tr><td>${esc(k)}</td><td class="r num">${fm(v.rec)}</td><td class="r num">${fm(v.dep)}</td><td class="r num ${cls(v.rec-v.dep)}">${sg(v.rec-v.dep)}</td></tr>`).join("")}</tbody></table></div>`:"";
  $("evLines").innerHTML=linesTable(e.lines.slice().reverse(),{group:true});
  renderBuvMarge(e);
  renderCaisse(e);
}
function renderEditions(){
  const fam=families(), multi=[...fam.entries()].filter(([,a])=>a.length>1);
  if(FICHE&&!multi.some(([k])=>k===curFam)){$("famChips").innerHTML="";$("famTable").innerHTML=`<tbody><tr><td class="muted">Une seule édition de ${esc(famOf(FICHE))} pour l'instant : la comparaison sera possible à la prochaine.</td></tr></tbody>`;$("famNotes").innerHTML="";return;}
  if(!multi.length){$("famChips").innerHTML="";$("famTable").innerHTML=`<tbody><tr><td class="muted">Il faut au moins deux éditions d'un même événement (même nom, année différente).</td></tr></tbody>`;$("famNotes").innerHTML="";return;}
  if(!curFam||!multi.some(([k])=>k===curFam))curFam=(multi.find(([k])=>/fete/i.test(k))||multi[0])[0];
  $("famChips").innerHTML=multi.map(([k])=>`<button type="button" class="chip ${k===curFam?"on":""}" data-f="${esc(k)}">${esc(k)}</button>`).join("");
  const eds=fam.get(curFam), n=eds.length, a=eds[n-2], z=eds[n-1];
  const head=`<thead><tr><th>Poste</th>${eds.map(e=>`<th class="r">${esc(e.year||e.name)}${e.upcoming?" (à venir)":""}</th>`).join("")}<th class="r">Écart ${esc(z.year)} / ${esc(a.year)}</th></tr></thead>`;
  const row=(lbl,f,invert,strong)=>{const d=f(z)-f(a);const c=Math.abs(d)<0.005?"":((d>0)!==!!invert?"pos":"neg");return `<tr class="${strong?"total":""}"><td>${esc(lbl)}</td>${eds.map(e=>`<td class="r num">${Math.abs(f(e))<0.005?"·":fm(f(e))}</td>`).join("")}<td class="r num ${c}">${Math.abs(d)<0.005?"·":sg(d)}</td></tr>`;};
  const keys=k=>[...new Set(eds.flatMap(e=>Object.keys(e[k])))].sort((x,y)=>(z[k][y]||0)+(a[k][y]||0)-(z[k][x]||0)-(a[k][x]||0));
  let h=head+`<tbody><tr class="grp"><td colspan="${n+2}">Recettes</td></tr>`;
  for(const k of keys("recCat"))h+=row(k,e=>e.recCat[k]||0,false);
  h+=row("Total recettes",e=>e.rec,false,true)+`<tr class="grp"><td colspan="${n+2}">Dépenses</td></tr>`;
  for(const k of keys("depCat"))h+=row(k,e=>e.depCat[k]||0,true);
  h+=row("Total dépenses",e=>e.dep,true,true)+row("Résultat",e=>e.res,false,true);
  if(eds.some(e=>e.subv>0))h+=row("Résultat hors subvention",e=>e.resHS,false,true);
  $("famTable").innerHTML=h+`</tbody>`;
  const notes=[], dv=k=>[...new Set([...Object.keys(a[k]),...Object.keys(z[k])])].map(c=>[c,(z[k][c]||0)-(a[k][c]||0)]).filter(x=>Math.abs(x[1])>1).sort((x,y)=>Math.abs(y[1])-Math.abs(x[1])).slice(0,3);
  if(z.upcoming) notes.push(`${esc(z.name)} n'a pas encore eu lieu : la colonne ne contient que des acomptes.`);
  const up=dv("depCat"), ur=dv("recCat");
  if(up.length) notes.push(`Dépenses qui ont le plus bougé entre ${esc(a.year)} et ${esc(z.year)} : ${up.map(([c,v])=>`${esc(c)} ${sg(v)}`).join(" ; ")}.`);
  if(ur.length) notes.push(`Recettes qui ont le plus bougé : ${ur.map(([c,v])=>`${esc(c)} ${sg(v)}`).join(" ; ")}.`);
  $("famNotes").innerHTML=notes.map(t=>`<li>${t}</li>`).join("");
}
const groupOf=l=>l.kind==="event"?l.parent:l.kind==="interne"?"(Mouvements internes)":"(Hors événements)";
function fillSelect(sel,first,values){const cur=sel.value;sel.innerHTML=`<option value="">${first}</option>`+values.map(n=>`<option>${esc(n)}</option>`).join("");if(values.includes(cur))sel.value=cur;}
function renderLines(){
  renderRappro();
  const arv=opView==="ar"; renderAR($("arOps"),""); $("arOps").hidden=!arv; $("lnCard").hidden=arv;
  if(arv&&!arLots("").length)$("arOps").innerHTML=`<div class="card"><p class="muted" style="margin:0">Aucune dépense à régler.</p></div>`, $("arOps").hidden=false;
  fillSelect($("fEv"),"Tous les événements",[...new Set(M.lines.map(groupOf))].sort());
  fillSelect($("fCat"),"Toutes les catégories",[...new Set(M.lines.map(l=>l.cat))].sort());
  const q=strip($("q").value), acc=$("fAcc").value, ev=$("fEv").value, cat=$("fCat").value, pt=$("fPt").value, du=$("fDu").value, au=$("fAu").value;
  const ls=M.lines.filter(l=>(!acc||l.acc===acc)&&(!ev||groupOf(l)===ev)&&(!cat||l.cat===cat)&&(!pt||(pt==="oui")===l.pointe)&&(!du||(l.iso&&l.iso>=du))&&(!au||(l.iso&&l.iso<=au))&&(!q||strip(l.des+" "+l.com+" "+l.evt+" "+l.type+" "+l.cat).includes(q))&&(opView!=="pj"||sansPj(l))).reverse();
  shownIds=ls.map(l=>l.id);
  const ids=new Set(S.ecr.map(e=>e.id)); for(const id of [...SEL]) if(!ids.has(id))SEL.delete(id);
  $("lnCount").textContent=`${ls.length} opérations · recettes ${fm(sumOf(ls,l=>l.rec))} · dépenses ${fm(sumOf(ls,l=>l.dep))}`;
  let sv=null; try{sv=localStorage.getItem("cahier-derniere-sauvegarde");}catch(e){}
  $("lastSave").textContent=sv?` · dernière sauvegarde Excel depuis cet appareil le ${fdate(sv)}`:" · aucune sauvegarde Excel faite depuis cet appareil";
  $("lnTable").innerHTML=linesTable(ls,{sel:true,group:true,lim:LN_LIM});
  $("lnMore").hidden=ls.length<=LN_LIM; $("lnMore").textContent=`Afficher plus d'opérations (${ls.length-LN_LIM} de plus)`;
  renderOpViews();
  syncSel();
}
// Rapprochement mensuel : sauvegarde Excel + relevé PDF de la banque déposés à Claude, qui renvoie les écarts
const MOISL=["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
function rapproDue(){
  const d=new Date(), pm=new Date(d.getFullYear(),d.getMonth()-1,1), ym=`${pm.getFullYear()}-${String(pm.getMonth()+1).padStart(2,"0")}`;
  const last=(P().rappro||{}).mois||"";
  return last>=ym?null:{ym,label:MOISL[pm.getMonth()]+(pm.getFullYear()!==d.getFullYear()?" "+pm.getFullYear():"")};
}
function renderRappro(){
  const el=$("rapBanner"); if(!el)return; const r=canWrite()?rapproDue():null; el.hidden=!r; if(!r)return;
  const last=(P().rappro||{}); 
  el.innerHTML=`<div class="row between"><div><b>Rapprochement de ${esc(r.label)} à faire</b><div class="small">Exportez les opérations du mois, puis déposez ce fichier à Claude avec le relevé PDF de la banque : il vous renvoie ce qui manque ou ne correspond pas. Seules les opérations du mois partent, sans annonceurs, donateurs ni membres.${last.mois?` <span class="muted">Dernier fait : ${esc(last.mois)}${last.par?` par ${esc(last.par)}`:""}.</span>`:""}</div></div>
    <div class="row"><button type="button" class="mini" data-rapsave="${r.ym}">Exporter les opérations du mois</button><button type="button" class="mini primary" data-rapok="${r.ym}">Marquer comme fait</button></div></div>`;
}
document.addEventListener("click",async e=>{
  const rs=e.target.closest("[data-rapsave]"); if(rs){const ym=rs.dataset.rapsave; const ls=M.lines.filter(l=>(l.iso||"").startsWith(ym)); if(!ls.length){flash("Aucune opération en "+ym+".");return;} exportCsv(ls,`rapprochement-${ym}.csv`); return;}
  const b=e.target.closest("[data-rapok]"); if(!b)return;
  const ym=b.dataset.rapok, [y,m]=ym.split("-");
  if(!await ask(`Le rapprochement de ${MOISL[+m-1]} ${y} est fait : le relevé de la banque correspond au cahier ?`,"Oui, c'est fait"))return;
  run(store.commit([{t:"merge",col:"parametres",id:"general",data:{rappro:{mois:ym,le:today(),par:S.user.nom}}}],{action:"Comptes",texte:`Rapprochement bancaire de ${MOISL[+m-1]} ${y} fait`}),"Rapprochement noté.");
});
function syncSel(){
  const all=$("selAll");
  if(all){const n=shownIds.filter(id=>SEL.has(id)).length;all.checked=n>0&&n===shownIds.length;all.indeterminate=n>0&&n<shownIds.length;}
  const b=$("bulk"); b.hidden=!SEL.size||!canWrite();
  if(SEL.size){
    const ls=M.lines.filter(l=>SEL.has(l.id)), shown=new Set(shownIds), hid=ls.filter(l=>!shown.has(l.id)).length;
    $("bulkInfo").innerHTML=`<b>${SEL.size} opération(s) sélectionnée(s)</b> · recettes ${fm(sumOf(ls,l=>l.rec))} · dépenses ${fm(sumOf(ls,l=>l.dep))}${hid?` · dont ${hid} hors du filtre affiché`:""}`;
  }
  document.querySelectorAll("#lnTable [data-sel]").forEach(c=>{c.checked=SEL.has(c.dataset.sel);c.closest("tr").classList.toggle("picked",c.checked);});
}
function pick(t,shift){
  const id=t.dataset.sel, on=t.checked;
  if(shift&&lastPick&&shownIds.includes(lastPick)){
    const a=shownIds.indexOf(lastPick), b=shownIds.indexOf(id), i=Math.min(a,b), j=Math.max(a,b);
    for(let k=i;k<=j;k++){if(on)SEL.add(shownIds[k]);else SEL.delete(shownIds[k]);}
  } else if(on)SEL.add(id); else SEL.delete(id);
  lastPick=id; syncSel();
}
let evFilter="all";
function renderEvenements(){
  const list=evList(), w=canWrite();
  for(const b of S.budgets){const n=eventKey(b.evenement).parent;if(n&&!list.some(x=>x.name===n))list.push({name:n,managed:null,ev:null});}
  const st=x=>x.managed?(x.managed.statut==="clos"?"clos":"ouvert"):"hors";
  const counts={all:list.length,ouvert:0,clos:0,hors:0}; list.forEach(x=>counts[st(x)]++);
  $("evFilt").innerHTML=[["all","Tous"],["ouvert","En cours"],["clos","Clos"],["hors","Non listés"]].map(([k,l])=>`<button type="button" class="chip ${evFilter===k?"on":""}" data-evf="${k}">${l} · ${counts[k]}</button>`).join("");
  const rows=list.filter(x=>evFilter==="all"||st(x)===evFilter).sort((a,b)=>evSortKey(b).localeCompare(evSortKey(a))||a.name.localeCompare(b.name));
  const fd=d=>d?fdate(d):"…";
  $("bgTable").innerHTML=`<thead><tr><th>Événement</th><th>Date</th><th>Statut</th><th class="r">Recettes prévues</th><th class="r">réalisées</th><th class="r">Dépenses prévues</th><th class="r">réalisées</th><th class="r">Résultat prévu</th><th class="r">réalisé</th><th class="r">Écart</th><th>Budget</th>${w?"<th></th>":""}</tr></thead><tbody>`+(rows.length?rows.map(x=>{
    const m=x.managed, e=x.ev, b=S.budgets.find(y=>eventKey(y.evenement).parent===x.name);
    const rr=e?e.rec:0, rd=e?e.dep:0, res=rr-rd, pr=b?b.recettes-b.depenses:null;
    const bst=!b?`<span class="pill neutral">Sans budget</span>`:rd>b.depenses+0.005?`<span class="pill bad">Dépenses dépassées</span>`:(e&&!e.upcoming&&res<pr-0.005)?`<span class="pill warn">Résultat sous le prévu</span>`:`<span class="pill good">Dans le budget</span>`;
    const stp=!m?`<span class="pill warn">Non listé</span>`:m.statut==="clos"?`<span class="pill neutral">Clos</span>`:`<span class="pill good">En cours</span>`;
    const dates=m&&m.debut?(dateSuspecte(x)?`<span class="pill warn">À vérifier</span> ${fd(m.debut)}`:fd(m.debut)+(m.fin&&m.fin!==m.debut?" → "+fd(m.fin):"")):`<span class="pill warn">Date à saisir</span>${evDate(x)?` <span class="muted">≈ ${fd(evDate(x))}</span>`:""}`;
    const note=(m&&m.note)||(b&&b.note);
    return `<tr><td><button type="button" class="link" data-ev="${esc(x.name)}"><b>${esc(x.name)}</b></button>${m&&m.sous&&m.sous.length?`<div class="small muted">Sous-rubriques : ${esc(m.sous.join(", "))}</div>`:""}${note?`<div class="small muted">${esc(note)}</div>`:""}</td><td class="small num">${dates}</td><td>${stp}</td><td class="r num">${b?fm(b.recettes):"·"}</td><td class="r num">${e?fm(rr):"·"}</td><td class="r num">${b?fm(b.depenses):"·"}</td><td class="r num">${e?fm(rd):"·"}</td><td class="r num ${b?"":"nil"}">${b?sg(pr):"·"}</td><td class="r num ${cls(res)} ${e?"":"nil"}">${e?sg(res):"·"}</td><td class="r num ${b&&e?cls(res-pr):""}">${b&&e?sg(res-pr):"·"}</td><td>${bst}</td>${w?`<td><button type="button" class="mini" data-evedit="${esc(x.name)}">${m?"Modifier":"Ajouter à la liste"}</button></td>`:""}</tr>`;
  }).join(""):`<tr><td colspan="12" class="muted">Aucun événement.</td></tr>`)+`</tbody>`;
  $("evAll").disabled=!list.some(x=>!x.managed&&x.ev);
  const sus=list.filter(dateSuspecte); $("evFix").hidden=!sus.length; $("evFix").textContent=`Corriger ${sus.length} date(s) à vérifier`;
}
function rapLines(){const acc=$("rAcc").value;return M.lines.filter(l=>l.acc===acc);}
function renderRap(){
  const ls=rapLines(), all=$("rAll").checked, until=$("rUntil").value;
  const solde=ls.reduce((s,l)=>s+l.rec-l.dep,0), pt=ls.filter(l=>l.pointe).reduce((s,l)=>s+l.rec-l.dep,0), np=ls.filter(l=>!l.pointe);
  const rel=$("rRel").value.trim()===""?null:parseNum($("rRel").value), ec=rel==null?null:round2(rel-pt);
  $("rTiles").innerHTML=`
    <div class="tile acc"><h3>Solde du cahier</h3><div class="v">${fm(solde)}</div><div class="s">${ls.length} opérations</div></div>
    <div class="tile"><h3>Solde vérifié</h3><div class="v">${fm(pt)}</div><div class="s">doit égaler le relevé</div></div>
    <div class="tile"><h3>Non vérifié</h3><div class="v">${sg(solde-pt)}</div><div class="s">${np.length} opération(s) en attente</div></div>
    <div class="tile ${ec==null?"":Math.abs(ec)<0.005?"good":"bad"}"><h3>Écart avec le relevé</h3><div class="v ${ec==null?"muted":Math.abs(ec)<0.005?"pos":"neg"}">${ec==null?"·":Math.abs(ec)<0.005?"0,00 €":sg(ec)}</div><div class="s">${ec==null?"saisissez le solde du relevé":Math.abs(ec)<0.005?"rapprochement juste":"relevé − solde vérifié"}</div></div>`;
  const shown=(all?ls:np).filter(l=>!until||!l.iso||l.iso<=until).reverse();
  $("rTitle").textContent=all?"Toutes les opérations du compte":"Opérations pas encore vues en banque";
  const todo=shown.filter(l=>!l.pointe).length;
  $("rBulk").textContent=`Marquer les ${todo} affichées comme vues en banque`; $("rBulk").disabled=!todo;
  $("rTable").innerHTML=linesTable(shown,{check:true});
}
function renderControles(){
  const sum=f=>M.lines.filter(f).reduce((s,l)=>s+l.rec-l.dep,0);
  const cc=sum(l=>l.acc==="CC"), la=sum(l=>l.acc==="LA");
  const open=sum(l=>l.kind==="interne"&&/solde du compte|recuperation du compte|apres changement de bureau/.test(strip(l.des+" "+l.evt)));
  const transf=sum(l=>l.kind==="interne")-open, ev=M.events.reduce((s,e)=>s+e.res,0), fon=sum(l=>l.kind==="fonct"), inv=sum(l=>l.kind==="invest"), ok=Math.abs(transf)<0.01;
  $("ctlRecon").innerHTML=`<tbody>
    <tr><td>Soldes repris à l'ouverture (ancien bureau)</td><td class="r num">${fm(open)}</td><td></td></tr>
    <tr><td>Résultat cumulé des événements</td><td class="r num">${sg(ev)}</td><td></td></tr>
    <tr><td>Fonctionnement (banque, assurance, AG, intérêts)</td><td class="r num">${sg(fon)}</td><td></td></tr>
    <tr><td>Investissements</td><td class="r num">${sg(inv)}</td><td></td></tr>
    <tr><td>Virements compte courant ↔ Livret A (doivent s'annuler)</td><td class="r num">${sg(transf)}</td><td>${ok?`<span class="pill good">Équilibrés</span>`:`<span class="pill bad">Écart à corriger</span>`}</td></tr>
    <tr class="total"><td>Trésorerie totale (compte courant ${fm(cc)} + Livret A ${fm(la)})</td><td class="r num">${fm(cc+la)}</td><td></td></tr></tbody>`;
  const groups=[], g=(title,ls,why)=>{ if(ls.length)groups.push(`<h3 style="margin:14px 0 6px">${esc(title)} · ${ls.length}</h3><p class="small muted" style="margin:0 0 6px">${why}</p><div class="scroll"><table>${linesTable(ls)}</table></div>`); };
  g("Sans date",M.lines.filter(l=>!l.iso),"Opérations comptées dans les totaux mais absentes de la courbe de trésorerie. Ouvrez-les pour saisir la date.");
  g("Nom d'événement avec espaces parasites",M.lines.filter(l=>l.evt!==l.evt.trim()||/\s{2,}/.test(l.evt)),"L'application les regroupe, mais mieux vaut corriger le nom.");
  g("Sans événement",M.lines.filter(l=>l.acc==="CC"&&!l.evt.trim()),"Classées en fonctionnement par défaut.");
  g("Recette et dépense sur la même opération",M.lines.filter(l=>l.rec>0&&l.dep>0),"Une opération devrait porter un seul sens.");
  g("Dépenses classées « Divers »",M.lines.filter(l=>l.cat==="Divers"),"L'intitulé ne permet pas d'identifier le poste (ex. « Cheque »). Choisissez le poste dans la fiche de l'opération, ou en une fois : onglet Opérations, filtre « Divers », cochez les lignes puis « Modifier… ».");
  $("ctlList").innerHTML=groups.join("")||`<p class="muted">Aucune anomalie détectée.</p>`;
}
function tsText(x){const d=x&&x.toDate?x.toDate():x?new Date(x):null;return d&&!isNaN(d)?d.toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"}):"à l'instant";}
function renderJournal(){
  const sel=(id,vals,lbl)=>{const v=$(id).value;$(id).innerHTML=`<option value="">${lbl}</option>`+vals.map(x=>`<option ${x===v?"selected":""}>${esc(x)}</option>`).join("");return vals.includes(v)?v:"";};
  const who=sel("jWho",[...new Set(S.journal.map(j=>j.nom).filter(Boolean))].sort(),"Tout le monde"), act=sel("jAct",[...new Set(S.journal.map(j=>j.action).filter(Boolean))].sort(),"Tous les types"), q=strip($("jQ").value);
  const JL=S.journal.filter(j=>(!who||j.nom===who)&&(!act||j.action===act)&&(!q||strip(j.texte||"").includes(q)));
  $("jTable").innerHTML=`<thead><tr><th>Quand</th><th>Qui</th><th>Opération</th><th>Détail</th></tr></thead><tbody>`+(JL.length?JL.slice(0,500).map(j=>`<tr><td class="num small">${esc(tsText(j.at))}</td><td class="small">${esc(j.nom||"")}</td><td><span class="pill ${j.action==="Suppression"?"bad":j.action==="Modification"?"warn":"neutral"}">${esc(j.action)}</span></td><td class="small">${esc(j.texte||"")}</td></tr>`).join(""):`<tr><td colspan="4" class="muted">${S.journal.length?"Rien pour ce filtre.":"Aucune opération enregistrée."}</td></tr>`)+`</tbody>`;
}
/* ---------- opérations régulières ---------- */
function recPending(){
  const t=today(), cur=t.slice(0,7), out=[];
  for(const r of P().recurrentes||[]){
    let ym=r.derniere?addMonth(r.derniere,1):(r.depuis||cur);
    if(r.depuis&&ym<r.depuis)ym=r.depuis;
    for(let g=0;g<36&&ym<=cur;g++,ym=addMonth(ym,1)){
      const iso=ym+"-"+String(Math.min(Math.max(parseInt(r.jour)||1,1),28)).padStart(2,"0");
      if(iso<=t)out.push({r,ym,iso});
    }
  }
  return out.sort((a,b)=>a.iso.localeCompare(b.iso));
}
function renderRecBanner(id){
  const el=$(id); if(!el)return;
  const p=canWrite()?recPending():[];
  el.hidden=!p.length;
  if(p.length) el.innerHTML=`${p.length} opération(s) régulière(s) à créer : ${esc(p.slice(0,3).map(x=>x.r.designation+" "+monthLabel(x.ym)).join(", "))}${p.length>3?"…":""} <button type="button" class="mini primary" data-gen="1">Voir et créer</button>`;
}

/* ---------- réglages ---------- */
function renderReglages(){
  const standalone=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
  $("instTxt").innerHTML=standalone?"L'application est installée sur cet appareil.":installEvt?"Installez l'application pour l'ouvrir depuis l'écran d'accueil, comme une application.":ios?"Sur iPhone ou iPad : ouvrez l'adresse dans Safari, touchez <b>Partager</b> puis <b>Sur l'écran d'accueil</b>.":"Dans le menu du navigateur, choisissez <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>.";
  $("instBtn").hidden=!installEvt||standalone;
  $("offTxt").textContent=DEMO?"En mode démonstration, les données restent sur cet appareil.":"Hors connexion, l'application reste utilisable : les opérations saisies sont gardées sur l'appareil puis envoyées au retour du réseau. Il faut s'être connecté au moins une fois sur l'appareil avec Internet.";
  renderAcces();
  if(!canWrite())return;
  renderDriveSettings();
  if(document.activeElement!==$("sFrais"))$("sFrais").value=String(P().fraisVirement).replace(".",",");
  if(document.activeElement!==$("sSeuil"))$("sSeuil").value=String(P().seuilTreso).replace(".",",");
  const rs=P().recurrentes||[];
  $("uTable").innerHTML=`<thead><tr><th>Intitulé</th><th>Compte</th><th>Événement</th><th class="r">Montant</th><th>Paiement</th><th>Jour</th><th>Depuis</th><th>Dernière créée</th><th></th></tr></thead><tbody>${rs.length?rs.map(r=>`<tr><td>${esc(r.designation)}</td><td class="small">${r.compte==="LA"?"Livret A":"Compte courant"}</td><td class="small">${esc(r.evenement)}</td><td class="r num ${r.sens==="rec"?"pos":"neg"}">${r.sens==="rec"?"+":"−"}${fm(+r.montant||0)}</td><td class="small">${esc(r.type)}</td><td class="num">${esc(r.jour)}</td><td class="small num">${esc(monthLabel(r.depuis))}</td><td class="small num">${esc(monthLabel(r.derniere))}</td><td><button type="button" class="mini" data-uedit="${esc(r.id)}">Modifier</button></td></tr>`).join(""):`<tr><td colspan="9" class="muted">Aucune opération régulière. Exemple : tenue de compte, 5,65 € le 11 de chaque mois.</td></tr>`}</tbody>`;
  renderAcces();
}

/* ---------- caisse d'un événement ---------- */
const DENOMS=[500,200,100,50,20,10,5,2,1,0.5,0.2,0.1,0.05,0.02,0.01];
const CAISSE_ACT=["Buvette & caisse","Réservations (repas, emplacements)","Goodies & textile","Tour du village","Autres produits"];
function caisseOf(name){
  const ev=M.events.find(x=>x.name===name), ls=ev?ev.lines:[];
  const fonds=sumOf(ls.filter(l=>l.fdc&&l.dep>0),l=>l.dep), retours=sumOf(ls.filter(l=>l.fdc&&l.rec>0),l=>l.rec);
  const depots=sumOf(ls.filter(l=>!l.fdc&&l.rec>0&&/depot|espece/.test(strip(l.type))),l=>l.rec);
  const doc=S.caisses.find(c=>c.id===slug(name)), sessions=((doc&&doc.sessions)||[]).slice().sort((a,b)=>String(a.date||"").localeCompare(String(b.date||"")));
  const compte=sumOf(sessions,s=>+s.montant||0);
  return {fonds,retours,depots,sessions,compte,depose:retours+depots,reste:round2(fonds+compte-retours-depots)};
}
const detailTxt=d=>Object.entries(d||{}).filter(([,q])=>+q>0).sort((a,b)=>+b[0]-+a[0]).map(([c,q])=>`${q}×${(+c/100).toLocaleString("fr-FR")} €`).join(" · ");
function parseDetail(s){const d={};String(s||"").replace(/(\d+)\s*×\s*([\d\s.,]+)\s*€/g,(_,q,v)=>{d[String(Math.round(parseNum(v)*100))]=+q;return "";});return d;}
function renderCaisse(e){
  $("caisseCard").hidden=false;
  const c=caisseOf(e.name), ec=c.sessions.length?c.reste:null, w=canWrite(), ev=M.events.find(x=>x.name===e.name), ls=ev?ev.lines:[];
  const fl=ls.filter(l=>l.fdc&&l.dep>0), dl=ls.filter(l=>(l.fdc&&l.rec>0)||(!l.fdc&&l.rec>0&&/depot|espece/.test(strip(l.type))));
  const li=l=>`<div class="st-i"><span>${fdate(l.iso)} · ${esc(l.des)}${l.acc==="LA"?" · Livret A":""}</span><b>${fm(l.rec||l.dep)}</b>${w?`<button type="button" class="mini" data-edit="${esc(l.id)}">Modifier</button>`:""}</div>`;
  const done1=c.fonds>0, done2=c.sessions.length>0, done3=c.depose>0&&ec!=null&&Math.abs(ec)<0.005;
  $("cS1").className="step"+(done1?" done":" cur"); $("cS2").className="step"+(done2?" done":done1?" cur":""); $("cS3").className="step"+(done3?" done":done2?" cur":"");
  $("cS1v").textContent=done1?fm(c.fonds):"aucun"; $("cS1l").innerHTML=fl.map(li).join("");
  $("cFond").className=done1?"":"primary"; $("cFond").textContent=done1?"+ Ajouter un autre fond de caisse":"+ Ajouter un fond de caisse";
  $("cS2v").textContent=done2?fm(c.compte)+" comptés":"à faire après l'événement";
  $("cCompt").className=done1&&!done2?"primary":"";
  $("cTable").innerHTML=c.sessions.length?`<thead><tr><th>Caisse</th><th>Date</th><th>Activité</th><th class="r">Espèces</th><th class="r">Carte</th><th>Détail</th>${w?"<th></th>":""}</tr></thead><tbody>${c.sessions.map(s=>`<tr><td>${esc(s.libelle)}</td><td class="num small">${fdate(s.date)}</td><td class="small">${esc(s.activite)}</td><td class="r num">${fm(+s.montant||0)}</td><td class="r num">${+s.cb?fm(+s.cb):""}</td><td class="small muted">${esc(detailTxt(s.detail))}${+s.fond?` · fond ${fm(+s.fond)} retiré`:""}</td>${w?`<td><button type="button" class="mini" data-cs="${esc(s.id)}">Modifier</button></td>`:""}</tr>`).join("")}</tbody>`:"";
  $("cS3v").textContent=c.depose>0?fm(c.depose)+" déposés":ec!=null&&ec>0.005?fm(ec)+" à déposer":"";
  $("cS3l").innerHTML=dl.map(li).join(""); $("cDepot").className=done2&&!done3?"primary":"";
  const lab=ec==null?"Reste à déposer":ec>0.005?"Reste à déposer":ec<-0.005?"Déposé en plus du compté":"Caisse soldée";
  $("cState").innerHTML=done3?`<span class="pill good">Caisse soldée</span>`:ec!=null&&ec>0.005?`<span class="pill warn">${fm(ec)} à déposer</span>`:done1&&!done2?`<span class="pill neutral">Fond prêt : ${fm(c.fonds)}</span>`:"";
  $("cTiles").innerHTML=`<div><span>Fond sorti</span><b>${fm(c.fonds)}</b></div><em>+</em><div><span>Compté</span><b>${fm(c.compte)}</b></div><em>−</em><div><span>Déposé</span><b>${fm(c.depose)}</b></div><em>=</em><div class="${ec==null?"":Math.abs(ec)<0.005?"ok":ec>0?"due":"over"}"><span>${lab}</span><b>${ec==null?"·":fm(Math.abs(ec))}</b></div>`;
}

/* ---------- encarts publicitaires ---------- */
const ASTAT={relancer:["À relancer","warn"],promis:["Promis","neutral"],paye:["Payé","good"],refuse:["Refusé","bad"]};
const ast=k=>ASTAT[k]||["?","neutral"];
let aYear=null, aFilter="all";
const isEncartLine=l=>l.kind==="event"&&l.family==="ENCART PUB"&&l.rec>0&&l.cat==="Encarts publicitaires";
function annName(des){
  const s=String(des||"").replace(/\(.*?\)/g," ").replace(/\b\d+(?:[.,]\d+)?\s*€/g," ").replace(/^\s*encarts?\s*(pub(licitaire)?s?)?\s*(n°\s*\d+)?\s*[-:]?\s*/i,"").replace(/[\s-]+$/,"").replace(/\s{2,}/g," ").trim();
  return s||String(des||"").trim();
}
function encartYears(){
  const ys=new Set([+today().slice(0,4)]);
  S.annonceurs.forEach(a=>Object.keys(a.encarts||{}).forEach(y=>ys.add(+y)));
  M.events.filter(e=>e.family==="ENCART PUB"&&e.year).forEach(e=>ys.add(e.year));
  ys.add(Math.max(...ys)+1);
  return [...ys].sort((a,b)=>b-a);
}
function renderEncarts(){
  const ys=encartYears(), cy=+today().slice(0,4);
  if(!aYear||!ys.includes(aYear)) aYear=S.annonceurs.some(a=>a.encarts&&a.encarts[cy+1])?cy+1:cy;
  $("aYear").innerHTML=ys.map(y=>`<option ${y===aYear?"selected":""}>${y}</option>`).join("");
  const y=aYear, py=y-1, en=(a,yy)=>(a.encarts||{})[yy];
  const all=S.annonceurs.slice().sort((a,b)=>String(a.nom).localeCompare(String(b.nom),"fr"));
  const by=(k,yy)=>all.filter(a=>en(a,yy||y)&&en(a,yy||y).statut===k);
  const tot=(k,yy)=>sumOf(by(k,yy),a=>+en(a,yy||y).montant||0);
  const ev=M.events.find(e=>e.name==="ENCART PUB "+y), cah=ev?(ev.recCat["Encarts publicitaires"]||0):0;
  $("aTiles").innerHTML=`
    <div class="tile good"><h3>Payé ${y}</h3><div class="v">${fm(tot("paye"))}</div><div class="s">${by("paye").length} annonceur(s) · au cahier ${fm(cah)}</div></div>
    <div class="tile"><h3>Promis</h3><div class="v">${fm(tot("promis"))}</div><div class="s">${by("promis").length} annonceur(s) à encaisser</div></div>
    <div class="tile acc"><h3>À relancer</h3><div class="v">${by("relancer").length}</div><div class="s">${fm(tot("relancer"))} attendus</div></div>
    <div class="tile"><h3>Payé ${py}</h3><div class="v">${fm(tot("paye",py))}</div><div class="s">${by("paye",py).length} annonceur(s) · reçus à faire ${y} : ${by("paye").filter(a=>!en(a,y).cerfa||en(a,y).cerfa==="afaire").length}</div></div>`;
  const renewable=all.filter(a=>en(a,py)&&["paye","promis"].includes(en(a,py).statut)&&!en(a,y));
  $("aRenew").textContent=`Reconduire ${renewable.length} annonceur(s) de ${py}`; $("aRenew").disabled=!renewable.length;
  const cnt=k=>k==="all"?all.length:k==="sans"?all.filter(a=>!en(a,y)).length:by(k).length;
  $("aFilt").innerHTML=[["all","Tous"],["relancer","À relancer"],["promis","Promis"],["paye","Payés"],["refuse","Refusés"],["sans","Sans encart "+y]].map(([k,l])=>`<button type="button" class="chip ${aFilter===k?"on":""}" data-af="${k}">${l} · ${cnt(k)}</button>`).join("");
  const refs=[...new Set(all.map(a=>a.referent).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr")), rf=$("aRef").value;
  $("aRef").innerHTML=`<option value="">Tous les membres</option>`+refs.map(r=>`<option ${r===rf?"selected":""}>${esc(r)}</option>`).join("");
  const q=strip($("aQ").value), w=canEnc(), wc=canWrite();
  const rows=all.filter(a=>(!rf||a.referent===rf)&&(aFilter==="all"||(aFilter==="sans"?!en(a,y):en(a,y)&&en(a,y).statut===aFilter))&&(!q||strip(a.nom+" "+(a.contact||"")).includes(q)));
  // une colonne par année qui a des encarts (5 dernières jusqu'à l'année affichée)
  const YC=[...new Set(S.annonceurs.flatMap(a=>Object.keys(a.encarts||{}).map(Number)))].filter(v=>v<=y).concat([y]).filter((v,i,ar)=>ar.indexOf(v)===i).sort((a,b)=>a-b).slice(-5);
  const cell=(c,yy)=>{if(!c)return `<td class="r num yc ${yy===y?"cur":""}">·</td>`;const m=+c.montant||0,k=c.statut;
    return `<td class="r num yc ${yy===y?"cur":""} st-${k}" title="${esc(ast(k)[0])}">${k==="refuse"?"refus":m?fm0(m):"·"}${k!=="paye"&&k!=="refuse"&&yy!==y?`<div class="small">${esc(ast(k)[0].toLowerCase())}</div>`:""}</td>`;};
  const totY=yy=>sumOf(rows,a=>{const c=en(a,yy);return c&&c.statut==="paye"?+c.montant||0:0;});
  $("aTable").innerHTML=`<thead><tr><th>Annonceur</th><th>Qui</th>${YC.map(yy=>`<th class="r yc ${yy===y?"cur":""}">${yy}</th>`).join("")}<th>Statut ${y}</th><th>Payé le</th><th>Reçu fiscal</th>${w?"<th></th>":""}</tr></thead><tbody>${rows.length?rows.map(a=>{
    const c=en(a,y), p=en(a,py), contact=[a.contact,a.tel,a.email].filter(Boolean).join(" · ");
    const stSel=w?`<select data-astat="${esc(a.id)}" aria-label="Statut ${y}"><option value="">Pas d'encart</option>${Object.entries(ASTAT).map(([k,[l]])=>`<option value="${k}" ${c&&c.statut===k?"selected":""}>${l}</option>`).join("")}</select>`:(c?`<span class="pill ${ast(c.statut)[1]}">${ast(c.statut)[0]}</span>`:"·");
    const cf=c&&c.cerfa&&CERFA[c.cerfa];
    return `<tr><td>${w?`<button type="button" class="link" data-aedit="${esc(a.id)}" title="Modifier la fiche"><b>${esc(a.nom)}</b></button>`:`<b>${esc(a.nom)}</b>`}${a.logo&&a.logo.u?` <a class="pill neutral" href="${esc(a.logo.u)}" target="_blank" rel="noopener" title="Ouvrir le logo">logo</a>`:a.logo?` <span class="pill neutral" title="Logo reçu">logo</span>`:""}${contact?`<div class="small muted">${esc(contact)}</div>`:""}${c&&c.com?`<div class="small muted">${esc(c.com)}</div>`:a.note?`<div class="small muted">${esc(a.note)}</div>`:""}</td><td class="small">${esc(a.referent||"")}</td>${YC.map(yy=>cell(en(a,yy),yy)).join("")}<td>${stSel}</td><td class="small num">${c&&c.statut==="paye"&&c.date?fdate(c.date):"·"}${c&&c.statut==="paye"&&c.type?`<div class="muted">${esc(c.type)}</div>`:""}</td><td>${cf?`<span class="pill ${cf[1]}">${esc(cf[0])}</span>`:"·"}${c&&c.recu&&c.recu.u?` <a class="pill neutral" href="${esc(c.recu.u)}" target="_blank" rel="noopener" title="${esc(c.recu.n||"")}">PDF${c.num?" n° "+esc(c.num):""}</a>`:""}</td>${w?`<td>${a.tel?`<a class="btn mini mob" href="tel:${esc(String(a.tel).replace(/[^\d+]/g,""))}">Appeler</a>`:""}${a.email?`<a class="btn mini mob" href="mailto:${esc(a.email)}">Mail</a>`:""}${wc&&(!c||c.statut!=="paye")?`<button type="button" class="mini primary" data-apay="${esc(a.id)}">Encaisser</button>`:""}</td>`:""}</tr>`;
  }).join(""):`<tr><td colspan="${7+YC.length}" class="muted">${S.annonceurs.length?"Aucun annonceur pour ce filtre.":"Aucun annonceur. « Reprendre les annonceurs du cahier » part des encarts déjà encaissés."}</td></tr>`}</tbody>${rows.length?`<tfoot><tr class="total"><td colspan="2">Total payé (${rows.length} annonceur(s) affiché(s))</td>${YC.map(yy=>`<td class="r num yc ${yy===y?"cur":""}">${fm0(totY(yy))}</td>`).join("")}<td colspan="${w?4:3}"></td></tr></tfoot>`:""}`;
  $("aSeed").disabled=!M.lines.some(isEncartLine);
}

/* ---------- relevé bancaire : lecture ---------- */
function parseCsv(txt){
  txt=txt.replace(/^﻿/,"");
  const head=txt.split(/\r?\n/).slice(0,40).join("\n"), cnt=c=>head.split(c).length-1;
  const sep=[";","\t",","].sort((a,b)=>cnt(b)-cnt(a))[0];
  const rows=[]; let row=[], f="", q=false;
  for(let i=0;i<txt.length;i++){
    const c=txt[i];
    if(q){ if(c==='"'){ if(txt[i+1]==='"'){f+='"';i++;} else q=false; } else f+=c; }
    else if(c==='"') q=true;
    else if(c===sep){row.push(f);f="";}
    else if(c==="\n"||c==="\r"){ if(c==="\r"&&txt[i+1]==="\n")i++; row.push(f);rows.push(row);row=[];f=""; }
    else f+=c;
  }
  if(f!==""||row.length){row.push(f);rows.push(row);}
  return rows.map(r=>r.map(x=>x.replace(/\s+/g," ").trim()));
}
async function readTable(file){
  const buf=await file.arrayBuffer();
  if(/\.xlsx?$/i.test(file.name)){
    if(typeof XLSX==="undefined")throw new Error("La bibliothèque Excel n'a pas pu se charger.");
    const wb=XLSX.read(buf,{type:"array",raw:true});
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:null});
  }
  let txt; try{txt=new TextDecoder("utf-8",{fatal:true}).decode(buf);}catch(e){txt=new TextDecoder("windows-1252").decode(buf);}
  return parseCsv(txt);
}
function detectMap(rows){
  for(let i=0;i<Math.min(rows.length,40);i++){
    const h=(rows[i]||[]).map(x=>strip(x));
    const d1=h.findIndex(x=>/^date/.test(x)&&!/valeur/.test(x)), d2=h.findIndex(x=>/^date/.test(x));
    const li=h.findIndex(x=>/libell|intitul|description|operation|detail/.test(x)&&!/^date/.test(x));
    const db=h.findIndex(x=>/debit/.test(x)), cr=h.findIndex(x=>/credit/.test(x)), mt=h.findIndex(x=>/montant/.test(x));
    if((d1>=0||d2>=0)&&li>=0&&(db>=0||cr>=0||mt>=0)) return {head:i,date:d1>=0?d1:d2,lib:li,deb:db,cre:cr,mnt:db<0&&cr<0?mt:-1};
  }
  return {head:-1,date:0,lib:1,deb:2,cre:3,mnt:-1};
}
function bankLines(rows,m){
  const out=[], cell=(r,i)=>i>=0?r[i]:null;
  for(let i=Math.max(0,m.head+1);i<rows.length;i++){
    const r=rows[i]; if(!r||!r.length)continue;
    const iso=parseDate(cell(r,m.date)); if(!iso)continue;
    const amt=m.mnt>=0?parseNum(cell(r,m.mnt)):Math.abs(parseNum(cell(r,m.cre)))-Math.abs(parseNum(cell(r,m.deb)));
    if(Math.abs(amt)<0.005)continue;
    out.push({iso,amt:round2(amt),lib:String(cell(r,m.lib)==null?"":cell(r,m.lib)).replace(/\s+/g," ").trim()});
  }
  return out;
}
function cleanLib(s){
  const c=String(s).replace(/^(PRLV SEPA|PRELEVEMENT( SEPA)?|VIR(EMENT)?( SEPA)?( RECU| EMIS| INST(ANTANE)?)?|CARTE X?\d{4}( \d{2}\/\d{2})?|PAIEMENT PAR CARTE( X\d{4})?( \d{2}\/\d{2})?)\s*/i,"")
    .replace(/\/(DE|FRM)\s+/i,"").replace(/\s*\/MOTIF\s+/i," – ").replace(/\s*\/(REF|ID|EREF|MDT|RUM|DATE|TIERS|ICS)\b.*$/i,"").replace(/\s{2,}/g," ").trim();
  return (c||String(s)).slice(0,120);
}
function typeFromLib(s){s=strip(s);return /^prlv|prelevement|^frais|cotis|commission/.test(s)?"Prélevement":/^vir|virement/.test(s)?"Virement":/carte|^cb\b/.test(s)?"CB":/remise.*ch|rem chq|cheque|^chq/.test(s)?"Cheques":/versement|depot|remise esp/.test(s)?"Dépôt":/retrait|dab/.test(s)?"Retrait":"Autre";}
function suggestEvent(iso,lib){
  const s=strip(lib);
  if(/frais|cotis|commission|tenue de compte|interet|abonnement|assurance|livret/.test(s))return "AUTRE";
  const t=Date.parse(iso); let best="", bd=Infinity;
  for(const x of evList().filter(isOpen)){
    const a=Date.parse(x.managed.debut||x.managed.fin||""), b=Date.parse(x.managed.fin||x.managed.debut||"");
    if(isNaN(a)||isNaN(b))continue;
    const d=t<a?a-t:t>b?t-b:0; if(d<bd){bd=d;best=x.name;}
  }
  return bd<=60*864e5?best:"";
}
function renderNet(){
  const n=$("net"); if(DEMO){n.hidden=true;return;}
  const off=!navigator.onLine; n.hidden=!off&&!S.pending;
  n.textContent=off?`Hors connexion : les modifications sont gardées sur cet appareil et seront envoyées au retour du réseau.${S.pending?` ${S.pending} en attente.`:""}`:`Synchronisation : ${S.pending} modification(s) en attente d'envoi.`;
}

/* ================= présentation ================= */
let pType="event", pKey=null, pIdx=0, pSlides=[], pLabel="";
const pMem={};
const nk=()=>"cahier-pres-"+pType+"-"+pKey;
function getNotes(){ if(nk() in pMem)return pMem[nk()]; try{return localStorage.getItem(nk())||"";}catch(e){return "";} }
function setNotes(v){ pMem[nk()]=v; try{localStorage.setItem(nk(),v);}catch(e){} }
const sg0=v=>(v>0.5?"+":v<-0.5?"−":"")+fm0(Math.abs(v));
const tone=v=>v>0.005?"good":v<-0.005?"bad":"";
const kpi=(l,v,s,t)=>`<div class="kpi ${t||""}"><span>${esc(l)}</span><b>${v}</b><small>${s?esc(s):"&nbsp;"}</small></div>`;
const lc=s=>String(s).replace(/^./,c=>c.toLowerCase());
// classement lisible : intitulé et montant au-dessus, barre en dessous ; le premier est mis en avant
function sBars(obj,kind,max){
  let items=Object.entries(obj).filter(([,v])=>v>0.005).sort((a,b)=>b[1]-a[1]);
  const tot=items.reduce((s,[,v])=>s+v,0); max=max||6;
  if(items.length>max){const rest=items.slice(max-1).reduce((s,[,v])=>s+v,0);items=items.slice(0,max-1);items.push(["Autres",rest]);}
  const top=Math.max(1,...items.map(([,v])=>v));
  return items.length?`<div class="rk ${kind}">${items.map(([k,v],i)=>`<div class="rk-r ${i===0?"first":""}"><div class="rk-l"><span>${esc(k)}</span><b>${fm0(v)}<i>${pct(v/tot)}</i></b></div><div class="rk-t"><div style="width:${Math.max(1.5,v/top*100)}%"></div></div></div>`).join("")}</div>`:`<p class="muted">Aucune opération.</p>`;
}
// résultat par événement : barres qui partent d'un axe central, montant au bout de la barre
function sDiv(evs){
  const max=Math.max(1,...evs.map(e=>Math.abs(e.res)));
  return `<div class="dv">${evs.map(e=>{const w=Math.abs(e.res)/max*48;return `<div class="dv-n">${esc(e.name)}${e.upcoming?" <i>à venir</i>":""}</div><div class="dv-t"><div class="dv-b ${e.res>=0?"p":"n"}" style="width:${w}%"></div></div><div class="dv-v ${e.res>=0?"p":"n"}">${sg0(e.res)}</div>`;}).join("")}</div>`;
}
// recettes face aux dépenses : deux barres à la même échelle, l'écart est nommé
function sBalance(rec,dep,res){
  const m=Math.max(rec,dep,1);
  return `<div class="bal"><div class="bal-r"><span>Recettes</span><div class="bal-t"><div class="bal-b in" style="width:${rec/m*100}%"></div></div><b>${fm0(rec)}</b></div>
    <div class="bal-r"><span>Dépenses</span><div class="bal-t"><div class="bal-b out" style="width:${dep/m*100}%"></div></div><b>${fm0(dep)}</b></div>
    <div class="bal-r res"><span>${res>=0?"Bénéfice":"Déficit"}</span><div class="bal-t"><div class="bal-b ${res>=0?"gain":"loss"}" style="margin-left:${Math.min(rec,dep)/m*100}%;width:${Math.abs(res)/m*100}%"></div></div><b class="${res>=0?"pos":"neg"}">${sg0(res)}</b></div></div>`;
}
// deux éditions côte à côte
function sVs(prev,e){
  const m=Math.max(prev.rec,prev.dep,e.rec,e.dep,1);
  const r=(lab,a,b,inv)=>{const d=b-a, good=inv?d<0:d>0;return `<div class="vs-r"><div class="vs-h"><span>${lab}</span><em class="${Math.abs(d)<0.5?"":good?"up":"down"}">${sg0(d)}</em></div><div class="vs-b"><div class="old" style="width:${a/m*100}%"></div><i>${fm0(a)}</i></div><div class="vs-b"><div class="new ${inv?"out":"in"}" style="width:${b/m*100}%"></div><i>${fm0(b)}</i></div></div>`;};
  return `<div class="vs"><div class="vs-leg"><span><i class="old"></i>${esc(prev.name)}</span><span><i class="new"></i>${esc(e.name)}</span></div>${r("Recettes",prev.rec,e.rec)}${r("Dépenses",prev.dep,e.dep,true)}</div>`;
}
const sl=(eyebrow,title,body)=>`<div class="eyebrow">${esc(eyebrow)}</div><h2>${String(title).replace(/ ([:;?!])/g,"&nbsp;$1")}</h2>${body}`;
const titleSlide=(over,title,sub)=>`<div class="sl-title"><div class="eyebrow">${esc(over)}</div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>`;
function notesSlide(eyebrow,auto){
  const mine=getNotes().split("\n").map(s=>s.trim()).filter(Boolean);
  const a=`<div><h3>Les constats</h3><ol class="pts">${auto.slice(0,mine.length?3:4).map(x=>`<li><span>${x}</span></li>`).join("")||"<li><span>Rien à signaler.</span></li>"}</ol></div>`;
  return sl(eyebrow,"À retenir",mine.length?`<div class="cols">${a}<div><h3>Nos pistes d'amélioration</h3><ol class="pts">${mine.slice(0,5).map(x=>`<li><span>${esc(x)}</span></li>`).join("")}</ol></div></div>`:a);
}
function ratiosOf(e){
  const R=k=>e.recCat[k]||0, D=k=>e.depCat[k]||0;
  return [["Buvette",R("Buvette & caisse"),D("Boissons")],
    ["Repas",R("Réservations (repas, emplacements)"),D("Traiteur & repas")+D("Boulangerie & desserts")],
    ["Goodies & textile",R("Goodies & textile"),D("Goodies & textile")],
    ["Encarts & impression",R("Encarts publicitaires")+R("Tour du village"),D("Impression & communication")],
    ["Animation & droits",0,D("Animation & spectacle")+D("Droits d'auteur (SACEM, SPRE)")]].filter(r=>r[1]>0||r[2]>0);
}
function sActs(rt){
  const m=Math.max(1,...rt.flatMap(r=>[r[1],r[2]]));
  return `<div class="act"><div class="act-leg"><span><i class="in"></i>ce qu'elle rapporte</span><span><i class="out"></i>ce qu'elle coûte</span></div>${rt.map(r=>`<div class="act-r"><div class="act-n">${esc(r[0])}</div><div class="act-bars"><div class="act-b">${r[1]?`<div class="in" style="width:${r[1]/m*100}%"></div><i>${fm0(r[1])}</i>`:`<i>aucune recette</i>`}</div><div class="act-b"><div class="out" style="width:${r[2]/m*100}%"></div><i>${fm0(r[2])}</i></div></div><div class="act-s ${r[1]-r[2]>=0?"pos":"neg"}">${sg0(r[1]-r[2])}</div></div>`).join("")}</div>`;
}
function sPay(pay){
  const it=Object.entries(pay).filter(([,v])=>v>0.005).sort((a,b)=>b[1]-a[1]), t=it.reduce((s,[,v])=>s+v,0);
  if(!t)return "";
  return `<div class="pay"><span class="pay-t">Encaissé en</span><div class="pay-bar">${it.map(([k,v],i)=>`<div class="c${Math.min(i,4)}" style="flex:${v}"></div>`).join("")}</div><div class="pay-leg">${it.slice(0,5).map(([k,v],i)=>`<span><i class="c${Math.min(i,4)}"></i>${esc(k)} ${pct(v/t)}</span>`).join("")}</div></div>`;
}
function deckEvent(e){
  const b=s=>`<b>${esc(s)}</b>`, prev=(families().get(e.family)||[]).filter(x=>x.year<e.year&&!x.upcoming).pop();
  const bg=S.budgets.find(x=>eventKey(x.evenement).parent===e.name);
  const m=evList().find(x=>x.name===e.name), d=m&&m.managed&&m.managed.debut;
  const out=[titleSlide(ASSO||"Bilan financier",e.name,`Bilan financier${d?" · "+fdate(d):""}`)];
  const head=e.upcoming?`${esc(e.name)} : ${fm0(e.dep)} déjà engagés`:Math.abs(e.res)<0.5?`${esc(e.name)} est à l'équilibre`:`${esc(e.name)} a ${e.res>0?"rapporté":"coûté"} <span class="${e.res>0?"pos":"neg"}">${fm0(Math.abs(e.res))}</span>`;
  const side=[];
  if(e.rec>0&&!e.upcoming)side.push(kpi("Marge",pct(e.margin),"résultat ÷ recettes",tone(e.res)));
  if(e.subv>0)side.push(kpi("Sans la subvention",sg0(e.resHS),"subvention "+fm0(e.subv),tone(e.resHS)));
  if(prev)side.push(kpi(prev.name,sg0(prev.res),"édition précédente",tone(prev.res)));
  if(bg)side.push(kpi("Budget prévu",sg0(bg.recettes-bg.depenses),"résultat attendu"));
  out.push(sl(e.name,head,`<div class="split"><div>${sBalance(e.rec,e.dep,e.res)}</div><div class="kcol">${side.slice(0,3).join("")}</div></div><p class="note">Les fonds de caisse (monnaie sortie puis redéposée) ne sont comptés ni en recettes ni en dépenses.</p>`));
  const tr=Object.entries(e.recCat).sort((x,y)=>y[1]-x[1])[0], td=Object.entries(e.depCat).sort((x,y)=>y[1]-x[1])[0];
  if(tr)out.push(sl(e.name,`${esc(tr[0])} : ${pct(tr[1]/e.rec)} des recettes`,`<div class="one"><h3>D'où vient l'argent · ${fm0(e.rec)}</h3>${sBars(e.recCat,"in",6)}</div>`));
  if(td)out.push(sl(e.name,`${esc(td[0])} : ${pct(td[1]/e.dep)} des dépenses`,`<div class="one"><h3>Où part l'argent · ${fm0(e.dep)}</h3>${sBars(e.depCat,"out",7)}</div>`));
  let mv=[];
  if(prev){
    mv=[...new Set([...Object.keys(e.depCat),...Object.keys(prev.depCat)])].map(c=>[c,(e.depCat[c]||0)-(prev.depCat[c]||0)]).filter(x=>Math.abs(x[1])>1).sort((x,y)=>Math.abs(y[1])-Math.abs(x[1])).slice(0,3);
    const dr=e.res-prev.res;
    out.push(sl(e.name,`Face à ${esc(prev.name)} : résultat <span class="${dr>=0?"pos":"neg"}">${sg0(dr)}</span>`,`<div class="split"><div>${sVs(prev,e)}</div><div class="kcol">${kpi("Résultat "+prev.year,sg0(prev.res),"",tone(prev.res))}${kpi("Résultat "+e.year,sg0(e.res),"",tone(e.res))}</div></div>${mv.length?`<p class="lead small2">Ce qui a le plus bougé : ${mv.map(([c,v])=>`${esc(lc(c))} <b>${sg0(v)}</b>`).join(" · ")}.</p>`:""}`));
  }
  const rt=ratiosOf(e);
  if(rt.length){const best=rt.filter(r=>r[1]>0).sort((x,y)=>(y[1]-y[2])-(x[1]-x[2]))[0];
    out.push(sl(e.name,best?`${esc(best[0])} : l'activité la plus rentable`:"Activité par activité",`${sActs(rt)}${sPay(e.pay)}`));}
  const auto=[];
  auto.push(e.upcoming?`${fm(e.dep)} déjà payés, sans recette en face pour l'instant.`:`Résultat ${b(sg(e.res))} pour ${fm(e.rec)} de recettes et ${fm(e.dep)} de dépenses.`);
  if(prev) auto.push(`Face à ${esc(prev.name)} : résultat ${b(sg(e.res-prev.res))}.`);
  if(td&&e.dep>0) auto.push(`Première dépense : ${esc(lc(td[0]))}, ${pct(td[1]/e.dep)} du total.`);
  if(e.subv>0) auto.push(`Sans la subvention de ${fm(e.subv)}, le résultat serait de ${b(sg(e.resHS))}.`);
  else if(mv.length) auto.push(`Plus forte hausse ou baisse : ${esc(lc(mv[0][0]))} (${sg(mv[0][1])}).`);
  out.push(notesSlide(e.name,auto));
  return out;
}
function deckYear(y){
  const evs=M.events.filter(e=>e.year===y), done=evs.filter(e=>!e.upcoming), up=evs.filter(e=>e.upcoming);
  const oth=M.lines.filter(l=>(l.kind==="fonct"||l.kind==="invest")&&l.year===y);
  const fon=oth.filter(l=>l.kind==="fonct").reduce((s,l)=>s+l.rec-l.dep,0), inv=oth.filter(l=>l.kind==="invest").reduce((s,l)=>s+l.rec-l.dep,0);
  const resEv=done.reduce((s,e)=>s+e.res,0), subv=done.reduce((s,e)=>s+e.subv,0), acomptes=up.reduce((s,e)=>s+e.res,0), tot=resEv+fon+inv+acomptes;
  const end=y+"-12-31", cut=M.maxIso&&M.maxIso<end?M.maxIso:end;
  const bal=acc=>M.lines.filter(l=>l.iso&&l.iso<=cut&&(!acc||l.acc===acc)).reduce((s,l)=>s+l.rec-l.dep,0);
  const label="Bilan "+y, out=[titleSlide(ASSO||"Bilan financier","Bilan financier "+y,`${done.length} événement(s) · ${fm0(bal())} disponibles au ${fdate(cut)}`)];
  const eq=(l,v,s,t)=>`<div class="eq-i ${t||""}"><span>${esc(l)}</span><b>${sg0(v)}</b><small>${esc(s||"")}</small></div>`;
  out.push(sl(label,Math.abs(tot)<0.5?`${y} : une année à l'équilibre`:`${y} se termine sur un ${tot>0?"excédent":"déficit"} de <span class="${tot>0?"pos":"neg"}">${fm0(Math.abs(tot))}</span>`,
    `<div class="eq">${eq("Événements",resEv,subv>0?"dont subventions "+fm0(subv):"",tone(resEv))}<em>+</em>${eq("Fonctionnement",fon,"banque, assurance, AG")}<em>+</em>${eq("Investissements",inv,"matériel durable")}${Math.abs(acomptes)>0.5?`<em>+</em>${eq("Acomptes",acomptes,"événements à venir")}`:""}<em>=</em>${eq("Résultat",tot,"de l'année",tone(tot)+" tot")}</div><p class="note">Chaque événement est rattaché à son année, y compris les acomptes payés avant. Les virements entre comptes sont exclus.</p>`));
  if(evs.length){
    const sorted=[...evs].sort((a,c)=>c.res-a.res), best=sorted[0], worst=sorted[sorted.length-1];
    out.push(sl(label,best&&best.res>0?`${esc(best.name)} en tête, ${esc(worst.name)} en dernier`:"Résultat par événement",sDiv(sorted.slice(0,9))));
    out.push(sl(label,"Recettes et dépenses par événement",`<table class="st"><thead><tr><th>Événement</th><th class="r">Recettes</th><th class="r">Dépenses</th><th class="r">Résultat</th></tr></thead><tbody>${evs.slice(0,9).map(e=>`<tr><td>${esc(e.name)}</td><td class="r num">${fm0(e.rec)}</td><td class="r num">${fm0(e.dep)}</td><td class="r num ${cls(e.res)}"><b>${sg0(e.res)}</b></td></tr>`).join("")}<tr class="total"><td>Total</td><td class="r num">${fm0(evs.reduce((s,e)=>s+e.rec,0))}</td><td class="r num">${fm0(evs.reduce((s,e)=>s+e.dep,0))}</td><td class="r num ${cls(resEv+acomptes)}">${sg0(resEv+acomptes)}</td></tr></tbody></table>`));
    const rc={}, dc={}; for(const e of evs){for(const [k,v] of Object.entries(e.recCat))rc[k]=(rc[k]||0)+v; for(const [k,v] of Object.entries(e.depCat))dc[k]=(dc[k]||0)+v;}
    const trc=Object.entries(rc).sort((a,c)=>c[1]-a[1])[0], tdc=Object.entries(dc).sort((a,c)=>c[1]-a[1])[0], sr=Object.values(rc).reduce((a,c)=>a+c,0), sd=Object.values(dc).reduce((a,c)=>a+c,0);
    if(trc)out.push(sl(label,`${esc(trc[0])} : ${pct(trc[1]/sr)} des recettes de l'année`,`<div class="one"><h3>D'où vient l'argent · ${fm0(sr)}</h3>${sBars(rc,"in",6)}</div>`));
    if(tdc)out.push(sl(label,`${esc(tdc[0])} : ${pct(tdc[1]/sd)} des dépenses de l'année`,`<div class="one"><h3>Où part l'argent · ${fm0(sd)}</h3>${sBars(dc,"out",7)}</div>`));
    const pairs=done.map(e=>[e,M.events.find(x=>x.family===e.family&&x.year===y-1&&!x.upcoming)]).filter(p=>p[1]);
    if(pairs.length){const dt=pairs.reduce((s,p)=>s+p[0].res-p[1].res,0);
      out.push(sl(label,`Face à ${y-1} : <span class="${dt>=0?"pos":"neg"}">${sg0(dt)}</span> sur les mêmes événements`,`<table class="st"><thead><tr><th>Événement</th><th class="r">${y-1}</th><th class="r">${y}</th><th class="r">Évolution</th></tr></thead><tbody>${pairs.map(([e,p])=>`<tr><td>${esc(e.family)}</td><td class="r num ${cls(p.res)}">${sg0(p.res)}</td><td class="r num ${cls(e.res)}">${sg0(e.res)}</td><td class="r num"><span class="chg ${e.res-p.res>=0?"up":"down"}">${e.res-p.res>=0?"▲":"▼"} ${fm0(Math.abs(e.res-p.res))}</span></td></tr>`).join("")}</tbody></table>`));}
  }
  out.push(sl(label,`${fm0(bal())} disponibles au ${fdate(cut)}`,`<div class="kpis">${kpi("Compte courant",fm0(bal("CC")))}${kpi("Livret A",fm0(bal("LA")))}</div>${tresoSvg(cut)}`));
  const bgs=evs.map(e=>[e,S.budgets.find(x=>eventKey(x.evenement).parent===e.name)]).filter(p=>p[1]);
  if(bgs.length) out.push(sl(label,"Le budget prévu face au réalisé",`<table class="st"><thead><tr><th>Événement</th><th class="r">Résultat prévu</th><th class="r">Réalisé</th><th class="r">Écart</th></tr></thead><tbody>${bgs.slice(0,9).map(([e,g])=>{const pr=g.recettes-g.depenses;return `<tr><td>${esc(e.name)}</td><td class="r num">${sg0(pr)}</td><td class="r num ${cls(e.res)}">${sg0(e.res)}</td><td class="r num"><span class="chg ${e.res-pr>=0?"up":"down"}">${e.res-pr>=0?"▲":"▼"} ${fm0(Math.abs(e.res-pr))}</span></td></tr>`;}).join("")}</tbody></table>`));
  const old=season; season=String(y); let auto=[]; try{auto=insights(evs).filter(x=>!/^<b>[^<]+<\/b> : résultat/.test(x));}finally{season=old;}
  out.push(notesSlide(label,auto));
  return out;
}
const slideHtml=(s,i,n)=>`<div class="slide"><div class="sl-in">${s}</div><div class="sl-foot"><span>${esc(ASSO)}</span><span>${esc(pLabel)} · ${i+1} / ${n}</span></div></div>`;
function renderPres(){
  const sel=$("pSel"), years=[...new Set([...seasonsOf(),...M.lines.filter(l=>l.kind!=="event"&&l.kind!=="interne"&&l.year).map(l=>l.year)])].sort();
  const opts=pType==="event"?[...M.events].reverse().map(e=>e.name):years.map(String).reverse();
  if(!opts.includes(String(pKey))){
    if(pType==="event"){const d=M.events.filter(e=>!e.upcoming);pKey=(d[d.length-1]||M.events[0]||{}).name||null;}
    else{const d=years.filter(y=>M.events.some(e=>e.year===y&&!e.upcoming));pKey=String(d[d.length-1]||years[years.length-1]||"")||null;}
  }
  sel.innerHTML=opts.map(o=>`<option>${esc(o)}</option>`).join(""); if(pKey)sel.value=pKey;
  if(document.activeElement!==$("pNotes"))$("pNotes").value=pKey?getNotes():"";
  const e=pType==="event"?M.events.find(x=>x.name===pKey):null;
  pSlides=!pKey?[]:pType==="event"?(e?deckEvent(e):[]):deckYear(+pKey);
  pLabel=pType==="event"?String(pKey||""):"Bilan "+pKey;
  $("pCount").textContent=pSlides.length?pSlides.length+" diapositives":"";
  $("pPlay").disabled=$("pPrint").disabled=!pSlides.length;
  $("deck").innerHTML=pSlides.length?pSlides.map((s,i)=>slideHtml(s,i,pSlides.length)).join(""):`<p class="muted">Aucune donnée à présenter pour l'instant.</p>`;
}
function showAt(i){pIdx=Math.max(0,Math.min(pSlides.length-1,i));$("showSlide").innerHTML=slideHtml(pSlides[pIdx],pIdx,pSlides.length);$("showPos").textContent=`${pIdx+1} / ${pSlides.length}`;}
function closeShow(){$("show").hidden=true;if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}
$("pPlay").onclick=()=>{if(!pSlides.length)return;$("show").hidden=false;showAt(0);try{const r=$("show").requestFullscreen&&$("show").requestFullscreen();if(r&&r.catch)r.catch(()=>{});}catch(e){}};
$("pPrint").onclick=()=>{$("printDeck").innerHTML=pSlides.map((s,i)=>slideHtml(s,i,pSlides.length)).join("");window.print();};
$("showSlide").onclick=()=>showAt(pIdx+1); $("shNext").onclick=()=>showAt(pIdx+1); $("shPrev").onclick=()=>showAt(pIdx-1); $("shClose").onclick=closeShow;
document.addEventListener("keydown",e=>{
  if($("show").hidden)return;
  if(["ArrowRight","PageDown"," ","Enter"].includes(e.key)){e.preventDefault();showAt(pIdx+1);}
  else if(["ArrowLeft","PageUp","Backspace"].includes(e.key)){e.preventDefault();showAt(pIdx-1);}
  else if(e.key==="Escape")closeShow();
});
document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement&&!$("show").hidden)closeShow();});
for(const r of document.querySelectorAll("input[name=pType]"))r.addEventListener("change",()=>{pType=r.value;pKey=null;renderPres();});
$("pSel").addEventListener("change",e=>{pKey=e.target.value;renderPres();});
$("pNotes").addEventListener("input",e=>{setNotes(e.target.value);renderPres();});

/* ================= navigation ================= */
// Rubriques du menu latéral, sous-onglets et fiche d'événement (#fiche/<onglet>/<événement>).
const ROUTES={
  accueil:{sec:"accueil",view:"accueil",title:"Accueil"},
  operations:{sec:"operations",view:"ecritures",title:"Comptes"},
  rapprochement:{sec:"plus",view:"rapprochement",title:"Pointage avec un relevé CSV"},
  evenements:{sec:"evenements",view:"evenements",title:"Événements"},
  stock:{sec:"stock",view:"stock",title:"Stock",sub:"stock"},
  mouvements:{sec:"stock",view:"mouvements",title:"Mouvements de stock",sub:"stock"},
  buvette:{sec:"stock",view:"buvette",title:"Analyse buvette",sub:"stock"},
  courses:{sec:"stock",view:"courses",title:"Liste de courses",sub:"stock"},
  achats:{sec:"stock",view:"achats",title:"Achats et consommation",sub:"stock"},
  encarts:{sec:"plus",view:"encarts",title:"Encarts publicitaires"},
  documents:{sec:"plus",view:"documents",title:"Documents"},
  synthese:{sec:"plus",view:"synthese",title:"Bilan de l'année",sub:"rap"},
  editions:{sec:"plus",view:"editions",title:"Comparer les éditions",sub:"rap"},
  tresorerie:{sec:"plus",view:"previsionnel",title:"Trésorerie prévisionnelle",sub:"rap"},
  presentation:{sec:"plus",view:"presentation",title:"Présentation",sub:"rap"},
  controles:{sec:"plus",view:"controles",title:"Vérifications",sub:"rap"},
  journal:{sec:"plus",view:"journal",title:"Historique des modifications",sub:"rap"},
  reglages:{sec:"plus",view:"reglages",title:"Réglages"},
  plus:{sec:"plus",view:"plus",title:"Plus"}
};
const SUBS={
  ops:[["operations","Opérations"],["rapprochement","Relevé de banque"]],
  stock:[["stock","Articles"],["mouvements","Mouvements"],["courses","Courses"],["achats","Achats et consommation"]],
  rap:[["synthese","Bilan de l'année"],["editions","Comparer les éditions"],["tresorerie","Trésorerie prévisionnelle"],["presentation","Présentation"],["controles","Vérifications"],["journal","Historique"]]
};
const FICHE_TABS=[["preparer","Préparer"],["cloturer","Clôturer"],["apercu","Vue d'ensemble"],["budget","Budget"],["resa","Réservations"],["caisse","Caisse"],["buvette","Buvette"],["stock","Stock"],["courses","Courses"],["comparer","Comparer"],["docs","Documents"],["ops","Opérations"]];
const ALIAS={ecritures:"operations",budget:"evenements",previsionnel:"evenements",acces:"reglages",stockev:"stock",evenement:"evenements"};
const VIEWS={preparer:()=>FICHE&&renderPreparer(FICHE),cloturer:()=>FICHE&&renderCloturer(FICHE),plus:renderPlus,soiree:()=>renderSoiree(FICHE),resa:()=>renderResa(FICHE),documents:()=>renderDocuments(),evdocs:()=>renderEvDocs(FICHE),accueil:renderAccueil,synthese:renderSynthese,ecritures:renderLines,evenements:renderEvenements,previsionnel:renderPrev,evenement:renderEvent,editions:renderEditions,encarts:renderEncarts,rapprochement:renderRap,presentation:renderPres,controles:renderControles,journal:renderJournal,reglages:renderReglages,stock:renderStock,stockev:renderStockEv,mouvements:renderMvts,buvette:renderBuvette,courses:renderCourses,achats:renderAchats};
let FICHE=null;
const ficheHash=(name,tab)=>"#fiche/"+(tab||"auto")+"/"+slug(name);
// v19.2 : la fiche se lit en 3 temps ; chaque temps regroupe des onglets
const TEMPS=[["preparer","Préparer",["preparer","budget","resa","courses"]],["cloturer","Clôturer",["cloturer","caisse","stock","docs","ops"]],["resultat","Résultat",["apercu","comparer"]]];
const SUBL={preparer:"Résumé",budget:"Budget",resa:"Réservations",courses:"Courses",cloturer:"Liste de clôture",caisse:"Caisse et dépôt",stock:"Stock",docs:"Justificatifs",ops:"Opérations",apercu:"Vue d'ensemble",buvette:"Buvette",comparer:"Comparer les éditions"};
function defaultTab(name){
  const x=evList().find(y=>y.name===name), m=x&&x.managed, d=m&&(m.fin||m.debut);
  if(!d||d>=today())return "preparer";
  return cloStatus(name).done?"apercu":"cloturer";
}
let FICHE_NEW=null;
function openFiche(name,tab){FICHE_NEW=name;location.hash=ficheHash(name,tab);window.scrollTo(0,0);}
function allEventNames(){return [...new Set([...evList().map(x=>x.name),...(FICHE_NEW?[FICHE_NEW]:[]),...S.budgets.map(b=>eventKey(b.evenement).parent),...S.previsions.map(p=>eventKey(p.evenement).parent)])];}
function showView(v){for(const k in VIEWS)$("v-"+k).classList.toggle("on",k===v);}
function show(){
  let h=decodeURIComponent(location.hash.replace("#",""));
  if(h.startsWith("action=")){const a=h.slice(7);history.replaceState(null,"","#accueil");h="accueil";setTimeout(()=>quick(a),80);}
  const b=document.body; b.classList.remove("fiche"); delete b.dataset.tab; b.dataset.route="";
  $("evHead").hidden=true; $("ficheEmpty").hidden=true;
  if(h.startsWith("fiche/")){
    const [,tab,sl]=h.split("/"), name=allEventNames().find(n=>slug(n)===sl);
    if(name){renderFiche(name,FICHE_TABS.some(x=>x[0]===tab)?tab:defaultTab(name));return;}
    h="evenements";
  }
  FICHE=null;
  h=ALIAS[h]||h;
  if(!ROUTES[h])h=!canWrite()&&canStock()?"stock":"accueil";
  const r=ROUTES[h]; b.dataset.route=h;
  $("pgTitle").textContent=r.title;
  document.querySelectorAll("#sideNav a[data-sec],#sideNav2 a[data-sec],.botnav a[data-sec]").forEach(a=>a.classList.toggle("on",a.dataset.sec===r.sec));
  // téléphone : une rubrique absente de la barre du bas (Stock, bilans, réglages…) allume « Plus »
  {const bn=[...document.querySelectorAll(".botnav a[data-sec]")];if(!bn.some(a=>a.dataset.sec===r.sec)){const pl=bn.find(a=>a.dataset.sec==="plus");if(pl)pl.classList.add("on");}}
  const sub=r.sub?SUBS[r.sub]:null;
  $("subnav").hidden=!sub; $("subnav").classList.remove("temps"); $("subnav2").hidden=true;
  $("subnav").innerHTML=sub?sub.map(([k,l])=>`<a href="#${k}" class="${k===h?"on":""}">${esc(l)}</a>`).join(""):"";
  $("empty").hidden=M.lines.length>0||h!=="accueil";
  showView(r.view);
  VIEWS[r.view]();
  renderRecBanner("recBanner"); renderRecBanner("recBanner2");
}
function renderFiche(name,tab){
  FICHE=name; curEv=pvEv=bvEv=seEv=coEv=name; curFam=famOf(name);
  const b=document.body; b.classList.add("fiche"); b.dataset.tab=tab; b.dataset.route="fiche";
  document.querySelectorAll("#sideNav a[data-sec],#sideNav2 a[data-sec],.botnav a[data-sec]").forEach(a=>a.classList.toggle("on",a.dataset.sec==="evenements"));
  $("pgTitle").textContent="Événements";
  const x=evList().find(y=>y.name===name)||{name,managed:null,ev:null}, m=x.managed, e=M.events.find(y=>y.name===name);
  const st=!m?pill2("Non listé","warn"):m.statut==="clos"?pill2("Clos","neutral"):pill2("En cours","good");
  const res=e&&!e.upcoming?(e.res>0.005?pill2("Bénéficiaire","good"):e.res<-0.005?pill2("Déficitaire","bad"):""):"";
  const d1=m&&m.debut, d2=m&&m.fin;
  const y=yearOf(name), next=y?famOf(name)+" "+(y+1):null, w=canWrite();
  $("evHead").hidden=false;
  $("evHead").innerHTML=`<div class="fh-top"><div class="fh-id"><nav aria-label="Fil d'Ariane" class="small"><a href="#evenements">Événements</a> / ${esc(name)}</nav><div class="fh-title"><h2>${esc(name)}</h2>${st}${res}</div><span class="small muted">${d1?(d2&&d2!==d1?`Du ${fdate(d1)} au ${fdate(d2)}`:`Le ${fdate(d1)}`)+(dateSuspecte(x)?" · date à vérifier (premier acompte ?)":""):"Date à saisir : bouton Modifier"}${m&&m.sous&&m.sous.length?` · sous-rubriques ${esc(m.sous.join(", "))}`:""}</span></div>
    <div class="row">${w?`<button type="button" data-fhedit="1">Modifier</button>`:""}${w&&next&&!allEventNames().includes(next)?`<button type="button" data-fhnext="${esc(next)}">Préparer ${esc(next)}</button>`:""}<button type="button" class="primary" data-fhpres="1">Présentation</button></div>
    <details class="menu fh-more"><summary class="btn" aria-label="Actions de l'événement">⋯</summary><div class="pop">${w?`<button type="button" data-fhedit="1">Modifier l'événement</button>`:""}${w&&next&&!allEventNames().includes(next)?`<button type="button" data-fhnext="${esc(next)}">Préparer ${esc(next)}</button>`:""}<button type="button" data-fhpres="1">Présentation</button></div></details></div>${rubHtml(name,tab,e)}`;
  const T=TEMPS.find(z=>z[2].includes(tab))||TEMPS[2], cs=cloStatus(name);
  $("subnav").hidden=false; $("subnav").classList.add("temps");
  $("subnav").innerHTML=TEMPS.map(([k,l,tabs])=>`<a href="${ficheHash(name,tabs[0])}" class="${T[0]===k?"on":""}">${l}${k==="cloturer"?` <span class="small muted">${cs.n}/${cs.items.length}</span>`:""}</a>`).join("");
  $("subnav2").hidden=false;
  $("subnav2").innerHTML=T[2].map(k=>`<a href="${ficheHash(name,k)}" class="${k===tab?"on":""}">${SUBL[k]}</a>`).join("");
  $("empty").hidden=true;
  if(tab==="preparer"){showView("preparer"); renderPreparer(name); return;}
  if(tab==="cloturer"){showView("cloturer"); renderCloturer(name); return;}
  if(tab==="apercu"||tab==="ops"){
    if(!e){showView("none");$("ficheEmpty").hidden=false;$("ficheEmpty").innerHTML=`<h3>Aucune opération pour l'instant</h3><p class="muted" style="margin:0">Commencez par le budget de l'événement, puis saisissez les opérations avec « + Nouveau ».</p><div class="row"><a class="btn primary" href="${ficheHash(name,"budget")}">Préparer le budget</a>${canWrite()?`<button type="button" data-fond="${esc(name)}">Préparer le fond de caisse</button>`:""}</div><div id="arFiche" style="text-align:left"></div>`;renderAR($("arFiche"),name);return;}
    showView("evenement"); renderEvent();
  } else if(tab==="caisse"){showView("evenement"); renderCaisse({name});}
  else if(tab==="budget"){showView("previsionnel"); renderPrev();}
  else if(tab==="soiree"){showView("soiree"); renderSoiree(name);}
  else if(tab==="resa"){showView("resa"); renderResa(name); const r=resaOf(name), old=[r.ha&&r.ha.mode==="api"&&r.ha.at,r.xl&&r.xl.at].filter(Boolean).sort()[0]; if(old&&Date.now()-Date.parse(old)>3600000&&(canWrite()))resaRefresh(name,true);}
  else if(tab==="buvette"){showView("buvette"); renderBuvette();}
  else if(tab==="stock"){showView("stockev"); renderStockEv();}
  else if(tab==="courses"){showView("courses"); renderCourses();}
  else if(tab==="comparer"){showView("editions"); renderEditions();}
  else if(tab==="docs"){showView("evdocs"); renderEvDocs(name);}
}
const pill2=(t,k)=>`<span class="pill ${k}">${esc(t)}</span>`;
function go(v){ if(location.hash==="#"+v)show(); else location.hash=v; }
let raf=0;
function render(){
  cancelAnimationFrame(raf);
  raf=requestAnimationFrame(()=>{
    const scr=!S.ready?"scrLoad":!S.user?"scrAuth":!S.role?"scrWait":"app";
    for(const s of ["scrLoad","scrAuth","scrWait","app"])$(s).hidden=s!==scr;
    document.body.classList.toggle("can-write",canWrite());
    document.body.classList.toggle("can-stock",canStock());
    document.body.classList.toggle("can-enc",canEnc()); document.body.classList.toggle("can-doc",canDoc()); document.body.classList.toggle("is-admin",isAdmin());
    if(scr==="scrWait")$("wUid").value=S.user.uid;
    if(scr!=="app")return;
    M=build(S.ecr);
    $("demo").hidden=!DEMO;
    renderNet();
    $("src").textContent=[ASSO,M.maxIso?`dernière opération le ${fdate(M.maxIso)}`:""].filter(Boolean).join(" · ");
    $("who").textContent=S.user.nom; $("whoRole").textContent=(S.me&&S.me.fonction)||ROLE_LBL[S.role]||S.role;
    $("whoIni").textContent=String(S.user.nom||"?").split(/\s+/).map(w=>w[0]||"").join("").slice(0,2).toUpperCase();
    $("bNew").hidden=!canWrite(); $("assoSide").textContent=ASSO||"Comité des fêtes";
    if(season!=="all"&&!seasonsOf().includes(+season))season="all";
    show();
  });
}

/* ================= saisie ================= */
let eTouched=new Set();
function eAuto(){
  const rec=$("eRec").checked, amt=parseNum($("eAmt").value)||1;
  const l=classify({acc:$("eAcc").value,iso:$("eDate").value,evt:$("eEvt").value==="__new"?"":$("eEvt").value,des:$("eDes").value,rec:rec?amt:0,dep:rec?0:amt,type:$("eType").value,com:"",poste:""});
  const cur=$("ePoste").value; $("ePoste").innerHTML=posteOptions(l.cat,cur); $("ePoste").value=cur;
  const fr=+P().fraisVirement||0;
  $("eFraisL").hidden=!!editing||rec||!(fr>0)||!/^(virement|sepa)$/.test(strip($("eType").value));
  $("eFraisM").textContent=fm(fr);
}
function openEcriture(id,preset){
  editing=id?(S.ecr.find(e=>e.id===id)||S.aregler.find(e=>e.id===id)):null;
  if(id&&!editing)return;
  const e=editing||Object.assign({compte:"CC",date:today(),evenement:"",designation:"",recette:0,depense:0,type:"Virement",commentaire:"",pointe:false,poste:""},preset||{});
  eTouched=new Set(editing?["type","poste","sens"]:[]);
  $("eTitle").textContent=editing?"Modifier l'opération":"Nouvelle opération";
  $("eAcc").value=e.compte==="LA"?"LA":"CC"; $("eDate").value=e.date||"";
  setEv($("eEvt"),e.evenement,e.date);
  $("eDes").value=e.designation||"";
  const rec=(+e.recette||0)>0; $("eRec").checked=rec; $("eDep").checked=!rec;
  const amt=rec?+e.recette:+e.depense||0; $("eAmt").value=amt?amt.toFixed(2).replace(".",","):"";
  $("eType").innerHTML=typeOptions(e.type||"Virement");
  $("ePoste").innerHTML=posteOptions("",e.poste||"");
  $("eCom").value=e.commentaire||""; $("ePt").checked=!!e.pointe; $("eSJ").checked=!!e.sansJustif; $("eAR").checked=isAR(e); $("eFrais").checked=true;
  ePieces=JSON.parse(JSON.stringify(e.pieces||[]));if($("ePieces"))renderEPieces(); eTicket=editing&&editing.ticketLignes&&editing.ticketLignes.length?editing.ticketLignes:null; eTicketTxt=""; eStockUI();
  $("eDel").hidden=$("eDup").hidden=!editing; $("eNext").hidden=!!editing; $("eErr").hidden=true;
  const seen=new Set(), des=[];
  for(const x of S.ecr.slice().sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")))){const k=strip(x.designation);if(k&&!seen.has(k)){seen.add(k);des.push(x.designation);}if(des.length>=400)break;}
  $("desList").innerHTML=des.map(d=>`<option value="${esc(d)}"></option>`).join("");
  eAuto();
  if(!$("dlgE").open)$("dlgE").showModal();
  (editing||$("eEvt").value?$("eDes"):$("eEvt")).focus();
}
function prefillFromHistory(){
  // reprend le type, le sens, le poste et le montant de la dernière opération de même intitulé
  const k=strip($("eDes").value); if(!k)return;
  const p=S.ecr.filter(x=>strip(x.designation)===k).sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")))[0]; if(!p)return;
  if(!eTouched.has("type")&&p.type)$("eType").innerHTML=typeOptions(p.type);
  if(!eTouched.has("sens")){const r=(+p.recette||0)>0;$("eRec").checked=r;$("eDep").checked=!r;}
  if(!eTouched.has("poste")&&p.poste)$("ePoste").innerHTML=posteOptions("",p.poste);
  if(!$("eAmt").value){const a=(+p.recette||0)>0?+p.recette:+p.depense||0;if(a)$("eAmt").value=a.toFixed(2).replace(".",",");}
}
$("fE").addEventListener("input",ev=>{const id=ev.target.id;if(id==="eType")eTouched.add("type");if(id==="ePoste")eTouched.add("poste");if(id==="eRec"||id==="eDep")eTouched.add("sens");eAuto();});
$("fE").addEventListener("change",ev=>{if(ev.target.id==="eDes"&&!editing)prefillFromHistory();eAuto();});
async function saveE(next){
  const err=$("eErr"), amt=round2(parseNum($("eAmt").value)), evt=$("eEvt").value;
  const fail=t=>{err.textContent=t;err.hidden=false;};
  if(!evt||evt==="__new")return fail("Choisissez l'événement.");
  if(!$("eDes").value.trim())return fail("Saisissez un intitulé.");
  if(!(amt>0))return fail("Le montant doit être un nombre positif, par exemple 125,50.");
  const rec=$("eRec").checked;
  const data={compte:$("eAcc").value,date:$("eDate").value||null,evenement:evt,designation:$("eDes").value.trim(),recette:rec?amt:0,depense:rec?0:amt,type:$("eType").value,commentaire:$("eCom").value.trim(),pointe:$("ePt").checked&&!$("eAR").checked,poste:$("ePoste").value,pieces:ePieces.slice(),sansJustif:!rec&&$("eSJ").checked&&!ePieces.length,statut:$("eAR").checked?"aregler":""};
  if(eTicket&&!rec)data.ticketLignes=eTicket.map(l=>Object.assign({label:l.label,q:l.q,pu:l.pu},l.ean?{ean:l.ean}:{}));
  if(eTicketTxt&&!rec)data.ticketTexte=eTicketTxt;
  const ops=[], jr=[];
  if(editing){ops.push({t:"update",col:"ecritures",id:editing.id,data});jr.push({action:"Modification",texte:resume(editing)+"  →  "+resume(data)});}
  else{
    ops.push(opNewEcr(data));jr.push({action:"Création",texte:resume(data)});
    if(!$("eFraisL").hidden&&$("eFrais").checked){
      const f={compte:data.compte,date:data.date,evenement:data.evenement,designation:"Frais virement",recette:0,depense:round2(+P().fraisVirement),type:"Prélevement",commentaire:"",pointe:false,poste:"Frais bancaires"};
      ops.push(opNewEcr(f,1));jr.push({action:"Création",texte:resume(f)});
    }
  }
  const ok=await run(store.commit(ops,jr),data.statut?(editing&&!isAR(editing)?"Opération sortie du cahier : elle est dans « À régler ».":"Dépense à régler enregistrée (hors cahier)."):editing&&isAR(editing)?"Dépense payée : elle entre dans le cahier.":editing?"Opération modifiée.":ops.length>1?"Opération et frais de virement enregistrés.":"Opération enregistrée.");
  if(!ok)return;
  const opId=editing?editing.id:ops[0].id, toStock=!next&&!rec&&(data.ticketLignes||data.ticketTexte)&&canStock()&&!S.mouvements.some(x=>x.ecriture===opId);
  if(next)openEcriture(null,{compte:data.compte,date:data.date,evenement:data.evenement,type:data.type});
  else $("dlgE").close();
  if(toStock){openMvt("entree",{evt:eventKey(data.evenement).parent,date:data.date,note:coGuessSupplier(data.designation),lien:opId,ticket:data.ticketLignes,ticketTexte:data.ticketTexte||""});flash("Articles du ticket : vérifiez les associations puis enregistrez (ou Annuler pour ne rien entrer en stock).");}
  eTicket=null; eTicketTxt="";
}
$("fE").addEventListener("submit",ev=>{ev.preventDefault();saveE(false);});
$("eNext").onclick=()=>{if($("fE").reportValidity())saveE(true);};
$("eDup").onclick=()=>{
  const e=editing; if(!e)return;
  openEcriture(null,{compte:e.compte,date:today(),evenement:e.evenement,designation:e.designation,recette:e.recette,depense:e.depense,type:e.type,commentaire:"",pointe:false,poste:e.poste||""});
  flash("Copie prête : vérifiez la date et le montant, puis enregistrez.");
};
$("eDel").onclick=async()=>{
  const e=editing; if(!e)return;
  $("dlgE").close();
  if(await ask(`Supprimer définitivement cette opération ?\n${resume(e)}`,"Supprimer"))
    if(await run(store.commit([{t:"delete",col:"ecritures",id:e.id}],{action:"Suppression",texte:resume(e)}))){
      const data=Object.assign({},e); delete data.id;
      flashUndo("Opération supprimée.",()=>run(store.commit([{t:"set",col:"ecritures",id:e.id,data}],{action:"Création",texte:"Suppression annulée : "+resume(e)}),"Opération rétablie."));
    }
};
/* ================= v18.3 : lignes d'articles lues sur le ticket ================= */
let eTicket=null, eTicketTxt="", TK=null, TK_TXT="";
function parseTicketLines(txt,maxTot){
  const L=String(txt||"").replace(/\r/g,"").split("\n").map(l=>l.replace(/\s+/g," ").trim()).filter(Boolean);
  const STOP=/total|sous.?total|carte|\bcb\b|esp[eè]ce|rendu|tva|\bht\b|\bttc\b|remise|fid[eé]lit|avantage|a payer|à payer|montant|solde|ticket|caisse|merci|siret|t[eé]l[eé]?phone|bon d.?achat|cagnotte|\bpoints?\b|nombre d|nb art|vente|paiement|contactless|sans contact|euros?\b|transaction|auto|banque|^date|^heure|capital|\bsasu?\b|\bsarl\b|\brcs\b|\bnaf\b|\bape\b|intracom|distribution|magasin|horaires|ouvert|www|http|@/i;
  const n=s=>parseFloat(String(s).replace(",","."));
  const out=[]; let last=null;
  for(const l of L){
    let m=l.match(/^(\d+(?:[,.]\d+)?)\s*(?:kg\s*)?[xX*×]\s*(\d+[,.]\d{2})\s*(?:€|eur)?(?:\/kg)?(?:\s+(\d+[,.]\d{2}))?/i); // « 2 x 1,93 »
    if(m&&last){last.q=n(m[1]);last.pu=n(m[2]);continue;}
    m=l.match(/^(.*?[A-Za-zÀ-ÿ]{2}.*?)\s+(-?\d+[,.]\d{2})\s*(?:€|eur)?(?:\s+[A-Z0-9]{1,2})?$/i);
    if(m&&!STOP.test(m[1])){
      let lab=m[1].trim(), q=1, pu=n(m[2]);
      const k=lab.match(/^(.*?)\s+(\d+(?:[,.]\d+)?)\s*[xX*×]\s*(\d+[,.]\d{2})\s*(?:€)?$/); // « COCA 2 x 1,93   3,86 »
      if(k){lab=k[1].trim();q=n(k[2]);pu=n(k[3]);}
      const k2=lab.match(/^(\d{1,3})\s*[xX*×]\s+(.*)$/); if(k2&&!k){q=n(k2[1]);lab=k2[2];pu=round2(pu/q);}
      if(pu>0&&lab.replace(/[^A-Za-zÀ-ÿ]/g,"").length>=3){last={label:lab.slice(0,80),q,pu};out.push(last);}else last=null;
      continue;
    }
  }
  const seen=new Set();
  return out.filter(l=>!(maxTot>0&&l.pu*l.q>maxTot+0.01)&&!/^[^A-Za-zÀ-ÿ]*[A-Za-zÀ-ÿ]{1,4}\W*$/.test(l.label)).filter(l=>{const k=l.label+"|"+l.q+"|"+l.pu;if(seen.has(k)&&out.length<4)return false;seen.add(k);return true;}).slice(0,80);
}
const TK_NUM={un:1,une:1,deux:2,trois:3,quatre:4,cinq:5,six:6,sept:7,huit:8,neuf:9,dix:10,douze:12};
const tkNorm=s=>strip(String(s||"").replace(/×/g,"x")).replace(/\blitres?\b/g,"l").replace(/(\d)[,.](\d)/g,"$1.$2").replace(/[^a-z0-9. ]/g," ").replace(/(\d)\s+(l|cl|ml|g|kg)\b/g,"$1$2").replace(/(\d)\s*x\s*(\d)/g,"$1 x $2").replace(/\s+/g," ").trim().split(" ").map(t=>TK_NUM[t]!=null?String(TK_NUM[t]):t).join(" ");
const tkToks=s=>tkNorm(s).split(" ").filter(t=>t.length>=2||/\d/.test(t)).filter(t=>!/^(de|du|la|le|les|et|en|x)$/.test(t));
// Factures « en colonnes » (ex. relevé/facture compte client Super U lu par OCR) :
// bloc des codes EAN, bloc des descriptions, puis une colonne de N nombres par champ (PU HT, remise, PU net, quantité, montant HT, taux TVA…)
function parseFactureColonnes(txt){
  const L=String(txt||"").replace(/\r/g,"").split("\n").map(l=>l.replace(/\s+/g," ").trim());
  const isEanLine=l=>l&&l.split(" ").every(t=>/^\d{8,14}$/.test(t));
  let i0=L.findIndex(isEanLine); if(i0<0)return null;
  const eans=[]; let i=i0; while(i<L.length&&(isEanLine(L[i])||!L[i])){if(L[i])eans.push(...L[i].split(" "));i++;}
  const N=eans.length; if(N<2)return null;
  const isNum=l=>/^-?\d+(?:[,.]\d+)?$/.test(l);
  const dStart=i; while(i<L.length&&!isNum(L[i]))i++;
  const desc=L.slice(dStart,i).filter(Boolean).join(" ");
  const nums=[]; while(i<L.length&&(isNum(L[i])||!L[i])){if(L[i])nums.push(L[i]);i++;}
  // découpage des descriptions : une description se termine par sa contenance (75CL, 6X1,75L, 1 LITRE, 125G…)
  const toks=desc.split(" "), segs=[]; let cur=[];
  const END=t=>/^\d+(?:[,.]\d+)?(?:CL|ML|L|G|GR|KG)$/i.test(t)||/X\d+(?:[,.]\d+)?(?:CL|ML|L|G|GR|KG)$/i.test(t)||/^(LITRES?|ENTI[ÈE]RE|VRAC|PI[ÈE]CE|KG)$/i.test(t);
  for(let k=0;k<toks.length;k++){
    cur.push(toks[k]);
    if(END(toks[k])){while(k+1<toks.length&&/^(\d+%|OFF|PROMO|LOT)$/i.test(toks[k+1]))cur.push(toks[++k]);segs.push(cur.join(" "));cur=[];}
  }
  if(cur.length)segs.push(cur.join(" "));
  let names=segs.length===N?segs:null;
  if(names){const by={};for(let k=0;k<N;k++){if(by[eans[k]]&&tkNorm(by[eans[k]])!==tkNorm(names[k])){names=null;break;}by[eans[k]]=names[k];}}
  // colonnes numériques
  const n=s=>parseFloat(String(s).replace(",","."));
  let qi=-1; for(let k=0;k+N<=nums.length;k++){if(nums.slice(k,k+N).every(v=>/^\d+,\d{3}$/.test(v))){qi=k;break;}}
  if(qi<0)return null;
  const qty=nums.slice(qi,qi+N).map(n), mt=nums.slice(qi+N,qi+2*N).map(n), tx=nums.slice(qi+2*N,qi+3*N);
  if(mt.length<N)return null;
  const rate=k=>{const v=tx[k];return v&&/^\d+\.\d$/.test(v)&&[2.1,5.5,10,20].includes(n(v))?n(v):0;};
  const ht=nums.slice(Math.max(0,qi-N),qi).map(n); // PU HT net (colonne avant la quantité)
  const agg=new Map();
  for(let k=0;k<N;k++){
    const ttc=(mt[k]||(ht[k]||0)*qty[k])*(1+rate(k)/100), e=eans[k];
    const x=agg.get(e)||{ean:e,label:names?names[k]:"",q:0,tot:0}; x.q+=qty[k]; x.tot+=ttc; agg.set(e,x);
  }
  return [...agg.values()].filter(x=>x.q>0).map(x=>({label:(x.label||"Article").slice(0,80),ean:x.ean,q:Math.round(x.q*1000)/1000,pu:Math.round(x.tot/x.q*100)/100}));
}
function tkVol(t){const m=t.match(/^(\d+(?:\.\d+)?)(l|cl|ml|kg|g)?$/);if(!m)return null;const v=+m[1],u=m[2]||"";return u==="cl"?v/100:u==="ml"?v/1000:u==="g"?1e6+v/1000:u==="kg"?1e6+v:u==="l"?v:-1e6-v;}
function tkMatch(label,ean){
  const map=P().ticketMap||{}, key=tkNorm(label), has=id=>id&&S.articles.some(a=>a.id===id);
  if(ean&&has(map["ean:"+ean]))return {id:map["ean:"+ean],sure:true};
  if(has(map[key]))return {id:map[key],sure:true};
  const T=tkToks(label), mul=s=>{const m=tkNorm(s).match(/(?:^| )(\d+) x \d/);return m?+m[1]:0;}, tm=mul(label); let best=null, bs=0;
  for(const a of S.articles.filter(a=>a.actif!==false)){
    if(mul(a.nom)!==tm)continue; // pack de 6 ≠ bouteille seule
    const A=tkToks(a.nom); if(!A.length)continue; let hit=0, numA=0, numHit=0, wordHit=0;
    for(const t of A){
      const vt=tkVol(t); if(vt!=null)numA++;
      const ok=T.some(u=>{if(u===t)return true;const vu=tkVol(u);if(vt!=null&&vu!=null)return Math.abs(vt-vu)<1e-6;return vt==null&&vu==null&&t.length>=3&&u.length>=3&&(u.startsWith(t.slice(0,Math.min(4,t.length)))||t.startsWith(u.slice(0,Math.min(4,u.length))));});
      if(ok){hit++;if(vt!=null)numHit++;else wordHit++;}
    }
    if(numA&&!numHit&&T.some(u=>tkVol(u)!=null))continue; // contenance différente : autre article
    if(!wordHit)continue; // au moins un mot en commun (pas seulement « 1 L »)
    const sc=hit/A.length+hit*0.01; if(sc>bs){bs=sc;best=a.id;}
  }
  return bs>=0.5?{id:best,sure:false}:null;
}
function tkApply(){ // quantités et prix de la réception d'après les lignes du ticket rattachées à un article
  if(!TK)return;
  const by=new Map(); TK.forEach(l=>{if(l.art){const x=by.get(l.art)||{q:0,pu:0};x.q+=l.q;x.pu=l.pu;by.set(l.art,x);}});
  for(const id of TK.ids||[])if(!by.has(id)){delete SM.qty[id];delete SM.pu[id];}
  for(const [id,x] of by){SM.qty[id]=String(round2(x.q)).replace(".",",");SM.pu[id]=dec(x.pu);}
  TK.ids=[...by.keys()]; SM.only=new Set([...(SM.only||[]),...by.keys()]); if(by.size&&SM.cat==="all")SM.cat="only";
}
function renderTk(){
  const el=$("sTicket"); if(!TK||!TK.length){el.hidden=!TK_TXT;el.innerHTML=TK_TXT?`<p class="small" style="margin:0">Aucune ligne d'article reconnue sur le ticket. ${tkTxtHtml()}</p>`:"";return;}
  el.hidden=false;
  const arts=S.articles.filter(a=>a.actif!==false).sort(artSort), ok=TK.filter(l=>l.art).length;
  el.innerHTML=`<details ${ok<TK.length?"open":""}><summary class="small"><b>Lu sur le ticket : ${TK.length} ligne(s) · ${fm(sumOf(TK,l=>l.q*l.pu))}</b>${(()=>{const c=tkCheck(TK,TK.tot);return c?(c.ok?` · <span class="pos">= total payé</span>`:` · <span class="neg">total payé ${fm(c.tot)}</span>`):"";})()} · ${ok} reconnue(s)${ok<TK.length?` · <span class="neg">${TK.length-ok} à associer ou ignorer</span>`:""}</summary>
    <div class="scroll" style="max-height:32vh;overflow-y:auto"><table><thead><tr><th>Ligne du ticket</th><th class="r">Qté</th><th class="r">Prix u.</th><th>Article du stock</th></tr></thead><tbody>${TK.map((l,i)=>`<tr><td class="small">${esc(l.label)}</td><td class="r num">${qfmt(l.q)}</td><td class="r num">${fm(l.pu)}</td>
      <td><select data-tk="${i}" aria-label="Article pour ${esc(l.label)}" style="max-width:260px"><option value="">— ignorer (hors stock) —</option>${arts.map(a=>`<option value="${esc(a.id)}" ${a.id===l.art?"selected":""}>${esc(a.nom)}</option>`).join("")}</select>${l.art&&!l.sure?` <span class="pill neutral">à vérifier</span>`:""}</td></tr>`).join("")}</tbody></table></div>
    <p class="small muted" style="margin:0">Vos choix sont retenus : la prochaine fois, la même ligne de ticket sera reconnue directement. ${tkTxtHtml()}</p></details>`;
}
function tkTxtHtml(){return TK_TXT?`<button type="button" class="link small" data-tktxt>Copier le texte lu par le scan</button>`:"";}
$("sTicket").addEventListener("click",e=>{if(e.target.closest("[data-tktxt]"))copyText(TK_TXT,"Texte du ticket copié : collez-le dans la conversation pour améliorer la lecture.");});
$("sTicket").addEventListener("change",e=>{const t=e.target;if(t.dataset.tk==null||!TK)return;const l=TK[+t.dataset.tk];l.art=t.value;l.sure=true;l.choix=true;tkApply();renderMvtTable();renderTk();});

/* v18.2 : d'une dépense du cahier vers le stock (articles achetés rattachés à l'opération) */
function eStockUI(){
  const e=editing, ok=!!e&&canStock()&&(+e.depense||0)>0;
  $("eStockF").hidden=!ok; if(!ok)return;
  const ms=S.mouvements.filter(m=>m.ecriture===e.id), val=round2(sumOf(ms,m=>(+m.qte||0)*(+m.pu||0)));
  $("eStockS").textContent=ms.length?`${ms.length} article(s) entré(s) en stock pour ${fm(val)}${Math.abs(val-(+e.depense))>=0.01?` sur ${fm(+e.depense)}`:" : le compte est bon"}.`
    :"Aucun article rattaché : entrez ce qui a été acheté pour mettre le stock et la liste de courses à jour, sans créer de nouvelle dépense.";
  $("eStock").textContent=ms.length?"Compléter les articles":"Entrer les articles en stock";
}
function coGuessSupplier(des){
  const d=strip(des||""); let best="";
  for(const f of coSuppliers()){const k=strip(f);if(k.length>=2&&new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}([^a-z0-9]|$)`).test(d)&&k.length>strip(best).length)best=f;}
  return best||String(des||"").split(/\s[-–]\s/)[0].trim();
}
$("eStock").onclick=()=>{
  const e=editing; if(!e)return;
  const ev=e.evenement?eventKey(e.evenement).parent:"", four=coGuessSupplier(e.designation), opt={evt:ev,date:e.date,note:four,lien:e.id};
  // pré-remplissage avec la liste de courses de l'événement pour ce fournisseur (si rien n'est encore rattaché)
  if(ev&&!S.mouvements.some(m=>m.ecriture===e.id)){
    try{const k=strip(four), ls=coPlan(ev).lines.filter(l=>l.buy>0&&l.fk&&l.fk===k);
      if(ls.length){opt.qty=Object.fromEntries(ls.map(l=>[l.a.id,String(l.buy).replace(".",",")]));opt.pu=Object.fromEntries(ls.map(l=>[l.a.id,dec(l.pu)]));opt.only=new Set(ls.map(l=>l.a.id));}
    }catch(err){}
  }
  if(e.ticketLignes&&e.ticketLignes.length&&!S.mouvements.some(m=>m.ecriture===e.id)){opt.ticket=e.ticketLignes;opt.ticketTexte=e.ticketTexte||"";delete opt.qty;delete opt.pu;delete opt.only;}
  $("dlgE").close(); openMvt("entree",opt);
  if(opt.only)flash(`Liste de courses ${four} reprise : corrigez d'après le ticket. « Tous » pour ajouter d'autres articles.`);
};

$("bNew").onclick=()=>openEcriture(null);
$("bTransfer").onclick=()=>{$("tDate").value=today();$("tAmt").value="";$("tErr").hidden=true;$("dlgT").showModal();};
$("fT").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const amt=round2(parseNum($("tAmt").value)), toLA=document.querySelector("input[name=tDir]:checked").value==="CC>LA", date=$("tDate").value;
  if(!(amt>0)){$("tErr").textContent="Le montant doit être un nombre positif.";$("tErr").hidden=false;return;}
  const base={date,evenement:"TRANSFERT COMPTE",type:"Virement",commentaire:"",pointe:false,poste:""};
  const ops=[opNewEcr(Object.assign({},base,{compte:"CC",designation:toLA?"Virement vers Livret A":"Virement depuis Livret A",recette:toLA?0:amt,depense:toLA?amt:0}),0),
             opNewEcr(Object.assign({},base,{compte:"LA",designation:toLA?"Virement depuis compte courant":"Virement vers compte courant",recette:toLA?amt:0,depense:toLA?0:amt}),1)];
  if(await run(store.commit(ops,{action:"Création",texte:`Virement interne du ${fdate(date)} : ${fm(amt)} ${toLA?"du compte courant vers le Livret A":"du Livret A vers le compte courant"}`}),"Virement enregistré sur les deux comptes."))$("dlgT").close();
});

/* ================= événements (liste et budget) ================= */
let evFrom=null, evCb=null;
function openEventDialog(name,cb){
  evCb=cb||null; evFrom=name||null;
  const x=name?(evList().find(y=>y.name===name)||{name,managed:null,ev:null}):null;
  const m=x&&x.managed, e=x&&x.ev, b=name?S.budgets.find(y=>eventKey(y.evenement).parent===name):null;
  $("vTitle").textContent=!name?"Nouvel événement":m?"Modifier l'événement":"Ajouter l'événement à la liste";
  $("vNom").value=name||"";
  $("vDeb").value=x&&!dateSuspecte(x)?evDate(x):(x&&peakOk(x)?peakDate(e):""); $("vFin").value=(m&&m.fin&&m.fin>=$("vDeb").value&&!dateSuspecte(x))?m.fin:"";
  $("vStat").value=(m&&m.statut)||"ouvert";
  $("vSous").value=((m&&m.sous)||(e?Object.keys(e.subs).filter(k=>k!=="Général"):[])).join(", ");
  $("vRec").value=b?dec(b.recettes):""; $("vDep").value=b?dec(b.depenses):"";
  $("vNote").value=(m&&m.note)||(b&&b.note)||"";
  const pvx=!!(name&&pvLines(name).length); $("vRec").readOnly=$("vDep").readOnly=pvx; $("vBudHint").hidden=!pvx;
  $("vDel").hidden=!m; $("vErr").hidden=true;
  $("dlgV").showModal(); $("vNom").focus();
}
$("evNew").onclick=()=>openEventDialog(null);
$("fV").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const name=eventKey($("vNom").value).parent, from=evFrom, err=$("vErr");
  const fail=t=>{err.textContent=t;err.hidden=false;};
  if(!name)return fail("Saisissez le nom de l'événement, avec l'année (ex. FETE 2027).");
  if(HORS_RE.test(name))return fail("Ce nom est réservé aux opérations hors événement.");
  if(!$("vDeb").value)return fail("Saisissez la date de l'événement : elle sert au classement et à la trésorerie prévisionnelle.");
  if($("vFin").value&&$("vFin").value<$("vDeb").value)return fail("Le dernier jour est avant la date de l'événement.");
  if(!from&&evList().some(x=>x.name===name&&x.managed))return fail("Cet événement existe déjà dans la liste.");
  const ops=[], jr=[];
  if(from&&name!==from){
    const ls=S.ecr.filter(e=>eventKey(e.evenement).parent===from), merge=evList().some(x=>x.name===name);
    if(!await ask(`${merge?"Fusionner":"Renommer"} « ${from} » ${merge?"avec":"en"} « ${name} » ? ${ls.length} opération(s) seront modifiées.`,merge?"Fusionner":"Renommer"))return;
    for(const e of ls){const k=eventKey(e.evenement);ops.push({t:"update",col:"ecritures",id:e.id,data:{evenement:k.sub?name+" - "+k.sub:name}});}
    ops.push({t:"delete",col:"evenements",id:slug(from)});
    const ob=S.budgets.find(b=>eventKey(b.evenement).parent===from); if(ob)ops.push({t:"delete",col:"budgets",id:ob.id});
    const oc=S.caisses.find(c=>c.id===slug(from));
    if(oc){if(!S.caisses.some(c=>c.id===slug(name)))ops.push({t:"set",col:"caisses",id:slug(name),data:{evenement:name,sessions:oc.sessions||[]}});ops.push({t:"delete",col:"caisses",id:slug(from)});}
    const op=pvDoc(from); if(op){if(!pvDoc(name))ops.push({t:"set",col:"previsions",id:slug(name),data:{evenement:name,lignes:op.lignes||[]}});ops.push({t:"delete",col:"previsions",id:op.id});}
    S.mouvements.filter(m=>m.evenement&&eventKey(m.evenement).parent===from).forEach(m=>{const k=eventKey(m.evenement);ops.push({t:"update",col:"mouvements",id:m.id,data:{evenement:k.sub?name+" - "+k.sub:name}});});
    jr.push({action:"Modification",texte:`Événement « ${from} » ${merge?"fusionné avec":"renommé en"} « ${name} » (${ls.length} opérations)`});
  }
  const prevM=S.evenements.find(m=>eventKey(m.nom).parent===(from||name))||S.evenements.find(m=>eventKey(m.nom).parent===name);
  const doc={...(prevM&&prevM.resa?{resa:prevM.resa}:{}),nom:name,debut:$("vDeb").value||null,fin:$("vFin").value||null,statut:$("vStat").value,sous:[...new Set($("vSous").value.split(/[,;]/).map(normEv).filter(Boolean))],note:$("vNote").value.trim()};
  ops.push({t:"set",col:"evenements",id:slug(name),data:doc});
  const r=$("vRec").value.trim(), d=$("vDep").value.trim(), oldB=S.budgets.find(b=>eventKey(b.evenement).parent===name);
  if(!$("vRec").readOnly){
    if(r||d)ops.push({t:"set",col:"budgets",id:oldB?oldB.id:slug(name),data:{evenement:name,recettes:round2(parseNum(r)),depenses:round2(parseNum(d)),note:doc.note}});
    else if(oldB&&(!from||from===name))ops.push({t:"delete",col:"budgets",id:oldB.id});
  }
  jr.push({action:"Événement",texte:`${name} : ${doc.statut==="clos"?"clos":"en cours"}${doc.debut?", du "+fdate(doc.debut):""}${doc.fin?" au "+fdate(doc.fin):""}${r||d?`, budget recettes ${fm(parseNum(r))} / dépenses ${fm(parseNum(d))}`:""}`});
  if(await run(store.commit(ops,jr),"Événement enregistré.")){$("dlgV").close();if(evCb)evCb(name);}
});
$("vDel").onclick=async()=>{
  const n=evFrom; $("dlgV").close();
  if(n&&await ask(`Retirer ${n} de la liste des événements ? Les opérations et le budget sont conservés.`,"Retirer"))
    await run(store.commit([{t:"delete",col:"evenements",id:slug(n)}],{action:"Événement",texte:`${n} retiré de la liste`}),"Événement retiré de la liste.");
};
$("evFix").onclick=async()=>{
  const all=evList().filter(dateSuspecte), sus=all.filter(peakOk), man=all.filter(x=>!peakOk(x));
  if(!sus.length){flash(`À saisir à la main (Modifier) : ${man.map(x=>x.name).join(", ")}. Il n'y a encore que des acomptes, le jour de l'événement ne peut pas être déduit.`,true);return;}
  if(!await ask(`Ces dates sont celles de la première opération (souvent un acompte), pas du jour de l'événement. Les remplacer par le jour qui compte le plus d'opérations ?\n\n${sus.map(x=>`${x.name} : ${fdate(x.managed.debut)} → ${fdate(peakDate(x.ev))}`).join("\n")}${man.length?`\n\nÀ saisir vous-même avec Modifier (que des acomptes pour l'instant) : ${man.map(x=>x.name).join(", ")}`:""}`,"Corriger"))return;
  const ops=sus.map(x=>({t:"merge",col:"evenements",id:slug(x.name),data:{debut:peakDate(x.ev),fin:null}}));
  await run(store.commit(ops,{action:"Événement",texte:`Dates corrigées : ${sus.map(x=>x.name+" "+fdate(peakDate(x.ev))).join(", ")}`}),`${sus.length} date(s) corrigée(s). Vérifiez-les dans chaque fiche.`);
};
$("evAll").onclick=async()=>{
  const add=evList().filter(x=>!x.managed&&x.ev); if(!add.length)return;
  if(!await ask(`Ajouter ${add.length} événement(s) du cahier à la liste ? Ceux sans opération depuis plus de 45 jours sont marqués « clos ». La date retenue est le jour qui compte le plus d'opérations : vérifiez-la ensuite.`,"Ajouter"))return;
  const lim=new Date(Date.now()-45*864e5).toISOString().slice(0,10);
  const ops=add.map(x=>({t:"set",col:"evenements",id:slug(x.name),data:{nom:x.name,debut:peakOk(x)?peakDate(x.ev):null,fin:null,statut:x.ev.upcoming||(x.ev.last&&x.ev.last>=lim)?"ouvert":"clos",sous:Object.keys(x.ev.subs).filter(k=>k!=="Général"),note:""}}));
  await run(store.commit(ops,{action:"Événement",texte:`${add.length} événements ajoutés à la liste`}),`${add.length} événement(s) ajouté(s) à la liste.`);
};

/* ================= modification de masse ================= */
const selRaw=()=>S.ecr.filter(e=>SEL.has(e.id));
$("bkNone").onclick=()=>{SEL.clear();renderLines();};
async function bulkPoint(v){
  const ls=selRaw().filter(e=>!!e.pointe!==v); if(!ls.length){flash("Rien à changer.");return;}
  await run(store.commit(ls.map(e=>({t:"update",col:"ecritures",id:e.id,data:{pointe:v}})),{action:v?"Vérification":"Dévérification",texte:`${ls.length} opérations ${v?"vérifiées":"dévérifiées"} (sélection)`}),`${ls.length} opération(s) ${v?"vérifiée(s)":"dévérifiée(s)"}.`);
}
$("bkPt").onclick=()=>bulkPoint(true); $("bkUnpt").onclick=()=>bulkPoint(false);
$("bkDel").onclick=async()=>{
  const raw=selRaw(); if(!raw.length)return;
  if(!await ask(`Supprimer définitivement ${raw.length} opération(s) ?\nRecettes ${fm(sumOf(raw,e=>+e.recette||0))}, dépenses ${fm(sumOf(raw,e=>+e.depense||0))}.`,"Supprimer"))return;
  if(await run(store.commit(raw.map(e=>({t:"delete",col:"ecritures",id:e.id})),{action:"Suppression",texte:`${raw.length} opérations supprimées : `+raw.slice(0,20).map(resume).join(" | ")+(raw.length>20?" | …":"")}),`${raw.length} opération(s) supprimée(s). Le détail reste dans le journal.`))SEL.clear();
};
$("bkDup").onclick=async()=>{
  const raw=selRaw(); if(!raw.length)return;
  const ops=raw.map((e,i)=>opNewEcr({compte:e.compte,date:e.date,evenement:e.evenement,designation:e.designation,recette:+e.recette||0,depense:+e.depense||0,type:e.type||"",commentaire:e.commentaire||"",pointe:false,poste:e.poste||""},i));
  if(await run(store.commit(ops,{action:"Création",texte:`${ops.length} opérations dupliquées : `+raw.slice(0,20).map(resume).join(" | ")}),`${ops.length} copie(s) créée(s) et sélectionnée(s) : « Modifier… » pour changer leur date ou leur événement.`)){SEL.clear();ops.forEach(o=>SEL.add(o.id));render();}
};
$("bkCsv").onclick=()=>exportCsv(M.lines.filter(l=>SEL.has(l.id)));
$("bkEdit").onclick=()=>{
  const n=SEL.size; if(!n)return;
  $("kTitle").textContent=`Modifier ${n} opération(s)`;
  for(const id of ["kOnEvt","kOnPoste","kOnType","kOnAcc","kOnDate","kOnPt","kOnCom","kOnDes"])$(id).checked=false;
  setEv($("kEvt"),"",today()); $("kPoste").innerHTML=posteOptions("",""); $("kType").innerHTML=typeOptions("Virement");
  $("kAcc").value="CC"; $("kDate").value=""; $("kPt").value="oui"; $("kComMode").value="add"; $("kCom").value=""; $("kFind").value=""; $("kRepl").value="";
  $("kErr").hidden=true; $("dlgK").showModal();
};
$("fK").addEventListener("input",e=>{const f=e.target.closest(".kf");if(f&&e.target.type!=="checkbox"){const c=f.querySelector("input[type=checkbox]");if(c)c.checked=true;}});
$("fK").addEventListener("change",e=>{const f=e.target.closest(".kf");if(f&&e.target.type!=="checkbox"&&e.target.value!=="__new"){const c=f.querySelector("input[type=checkbox]");if(c)c.checked=true;}});
$("fK").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const on=id=>$(id).checked, err=$("kErr"), fail=t=>{err.textContent=t;err.hidden=false;};
  const evt=$("kEvt").value, poste=$("kPoste").value, type=$("kType").value, acc=$("kAcc").value, date=$("kDate").value, pt=$("kPt").value==="oui", com=$("kCom").value.trim(), find=$("kFind").value, repl=$("kRepl").value;
  if(on("kOnEvt")&&(!evt||evt==="__new"))return fail("Choisissez l'événement.");
  if(on("kOnDate")&&!date)return fail("Choisissez la date.");
  if(on("kOnDes")&&!find)return fail("Indiquez le texte à remplacer dans l'intitulé.");
  const parts=[];
  if(on("kOnEvt"))parts.push("événement → "+evt);
  if(on("kOnPoste"))parts.push("poste → "+(poste||"automatique"));
  if(on("kOnType"))parts.push("paiement → "+type);
  if(on("kOnAcc"))parts.push("compte → "+(acc==="LA"?"Livret A":"compte courant"));
  if(on("kOnDate"))parts.push("date → "+fdate(date));
  if(on("kOnPt"))parts.push(pt?"vérifiées":"pas encore vues en banque");
  if(on("kOnCom"))parts.push(($("kComMode").value==="add"?"commentaire complété : ":"commentaire remplacé : ")+com);
  if(on("kOnDes"))parts.push(`intitulé « ${find} » → « ${repl} »`);
  if(!parts.length)return fail("Cochez au moins un champ à modifier.");
  const ops=[];
  for(const e of selRaw()){
    const d={};
    if(on("kOnEvt")&&e.evenement!==evt)d.evenement=evt;
    if(on("kOnPoste")&&(e.poste||"")!==poste)d.poste=poste;
    if(on("kOnType")&&e.type!==type)d.type=type;
    if(on("kOnAcc")&&(e.compte==="LA"?"LA":"CC")!==acc)d.compte=acc;
    if(on("kOnDate")&&e.date!==date)d.date=date;
    if(on("kOnPt")&&!!e.pointe!==pt)d.pointe=pt;
    if(on("kOnCom")){const old=e.commentaire||"", v=$("kComMode").value==="add"?(old&&com?old+" "+com:old||com):com;if(v!==old)d.commentaire=v;}
    if(on("kOnDes")){const v=String(e.designation||"").split(find).join(repl);if(v!==e.designation)d.designation=v;}
    if(Object.keys(d).length)ops.push({t:"update",col:"ecritures",id:e.id,data:d});
  }
  if(!ops.length)return fail("Aucune opération n'est modifiée : elles ont déjà ces valeurs.");
  if(await run(store.commit(ops,{action:"Modification",texte:`Modification groupée de ${ops.length} opérations : ${parts.join(" ; ")}`}),`${ops.length} opération(s) modifiée(s).`))$("dlgK").close();
});

/* ================= opérations régulières ================= */
let uEditing=null, GEN=[];
function openRec(id){
  uEditing=id?(P().recurrentes||[]).find(r=>r.id===id):null;
  const r=uEditing||{designation:"",compte:"CC",evenement:"AUTRE",sens:"dep",montant:0,type:"Prélevement",poste:"",jour:1,depuis:today().slice(0,7)};
  $("uDes").value=r.designation; $("uAcc").value=r.compte==="LA"?"LA":"CC"; setEv($("uEvt"),r.evenement,today());
  $("uRec").checked=r.sens==="rec"; $("uDep").checked=r.sens!=="rec"; $("uAmt").value=dec(r.montant);
  $("uType").innerHTML=typeOptions(r.type); $("uPoste").innerHTML=posteOptions("",r.poste||"");
  $("uJour").value=r.jour||1; $("uDepuis").value=r.depuis||today().slice(0,7);
  $("uDel").hidden=!uEditing; $("uErr").hidden=true; $("dlgU").showModal();
}
$("uNew").onclick=()=>openRec(null);
$("fU").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const amt=round2(parseNum($("uAmt").value)), evt=$("uEvt").value, depuis=ymOf($("uDepuis").value), err=$("uErr");
  if(!evt||evt==="__new"){err.textContent="Choisissez l'événement.";err.hidden=false;return;}
  if(!(amt>0)){err.textContent="Le montant doit être un nombre positif.";err.hidden=false;return;}
  if(!depuis){err.textContent="Indiquez le mois de départ, par exemple 2026-11.";err.hidden=false;return;}
  const r={id:uEditing?uEditing.id:"r"+Date.now().toString(36),designation:$("uDes").value.trim(),compte:$("uAcc").value,evenement:evt,sens:$("uRec").checked?"rec":"dep",montant:amt,type:$("uType").value,poste:$("uPoste").value,jour:Math.min(Math.max(parseInt($("uJour").value)||1,1),28),depuis,derniere:uEditing&&uEditing.depuis===depuis?uEditing.derniere||null:null};
  const list=(P().recurrentes||[]).filter(x=>x.id!==r.id).concat([r]);
  if(await run(store.commit([{t:"merge",col:"parametres",id:"general",data:{recurrentes:list}}],{action:"Réglages",texte:`Opération régulière « ${r.designation} » : ${fm(r.montant)} le ${r.jour} de chaque mois, depuis ${monthLabel(r.depuis)}`}),"Opération régulière enregistrée."))$("dlgU").close();
});
$("uDel").onclick=async()=>{
  const r=uEditing; $("dlgU").close();
  if(r&&await ask(`Supprimer l'opération régulière « ${r.designation} » ? Les opérations déjà créées sont conservées.`,"Supprimer"))
    await run(store.commit([{t:"merge",col:"parametres",id:"general",data:{recurrentes:(P().recurrentes||[]).filter(x=>x.id!==r.id)}}],{action:"Réglages",texte:`Opération régulière « ${r.designation} » supprimée`}),"Opération régulière supprimée.");
};
$("sFraisOk").onclick=()=>{const v=round2(parseNum($("sFrais").value)), s=round2(parseNum($("sSeuil").value));run(store.commit([{t:"merge",col:"parametres",id:"general",data:{fraisVirement:v,seuilTreso:s}}],{action:"Réglages",texte:`Frais par virement : ${fm(v)} · seuil d'alerte de trésorerie : ${fm(s)}`}),"Réglages enregistrés.");};
function openGen(){
  GEN=recPending(); if(!GEN.length)return;
  $("gTable").innerHTML=`<thead><tr><th></th><th>Date</th><th>Intitulé</th><th>Événement</th><th class="r">Montant</th></tr></thead><tbody>${GEN.map((x,i)=>`<tr><td><input type="checkbox" data-gi="${i}" checked aria-label="Créer"></td><td class="num">${fdate(x.iso)}</td><td>${esc(x.r.designation)}</td><td class="small">${esc(x.r.evenement)}</td><td class="r num ${x.r.sens==="rec"?"pos":"neg"}">${x.r.sens==="rec"?"+":"−"}${fm(+x.r.montant)}</td></tr>`).join("")}</tbody>`;
  $("dlgG").showModal();
}
$("fG").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const chosen=GEN.filter((x,i)=>$("gTable").querySelector(`[data-gi="${i}"]`).checked);
  const ops=chosen.map((x,i)=>opNewEcr({compte:x.r.compte,date:x.iso,evenement:x.r.evenement,designation:x.r.designation,recette:x.r.sens==="rec"?+x.r.montant:0,depense:x.r.sens==="rec"?0:+x.r.montant,type:x.r.type,commentaire:"Opération régulière",pointe:false,poste:x.r.poste||""},i));
  const last={}; GEN.forEach(x=>{if(!last[x.r.id]||x.ym>last[x.r.id])last[x.r.id]=x.ym;});
  ops.push({t:"merge",col:"parametres",id:"general",data:{recurrentes:(P().recurrentes||[]).map(r=>last[r.id]?Object.assign({},r,{derniere:last[r.id]}):r)}});
  if(await run(store.commit(ops,{action:"Création",texte:`${chosen.length} opérations régulières créées${GEN.length>chosen.length?`, ${GEN.length-chosen.length} ignorées`:""}`}),`${chosen.length} opération(s) régulière(s) créée(s).`))$("dlgG").close();
});

/* ================= v18 : dépenses à régler (hors cahier jusqu'au paiement) ================= */
// Une réception de stock « à régler » crée une ligne par poste, liées par un même lot : elles se paient ensemble (un ticket = un paiement).
let arPaying=null;
const arAmt=e=>(+e.depense||0)-(+e.recette||0);
function arLots(ev){
  const m=new Map();
  for(const e of S.aregler.filter(e=>!ev||e.evenement===ev)){const k=e.lot||e.id;if(!m.has(k))m.set(k,[]);m.get(k).push(e);}
  return [...m.values()].map(items=>{items.sort((a,b)=>arAmt(b)-arAmt(a));const f=items[0];return {key:f.lot||f.id,items,first:f,tot:round2(sumOf(items,arAmt)),
    label:items.length>1?f.designation.replace(/ – [^–]+$/,""):f.designation};}).sort((a,b)=>String(a.first.date||"").localeCompare(String(b.first.date||"")));
}
function arMatch(L){ // opération du cahier qui ressemble au paiement (ex. ligne importée du relevé) : même montant total, dans les 60 jours
  const amt=L.tot, d0=L.first.date||"", lim=d=>{const t=Date.parse(d0);return isNaN(t)?"":new Date(t+d*864e5).toISOString().slice(0,10);};
  const lo=lim(-3), hi=lim(60);
  return S.ecr.filter(x=>Math.abs(((+x.depense||0)-(+x.recette||0))-amt)<0.005&&(!lo||!x.date||(x.date>=lo&&x.date<=hi)))
    .sort((a,b)=>(b.evenement===L.first.evenement)-(a.evenement===L.first.evenement)||String(a.date||"").localeCompare(String(b.date||"")))[0]||null;
}
function renderAR(el,ev){
  if(!el)return;
  const lots=arLots(ev);
  if(!lots.length){el.innerHTML="";return;}
  const w=canWrite(), tot=sumOf(lots,L=>L.tot);
  el.innerHTML=`<div class="card"><div class="row between"><h2>À régler <span class="small muted">· ${lots.length} dépense(s) pas encore payée(s) · ${fm(tot)}</span></h2></div>
    <p class="small muted" style="margin:0">Ces montants ne sont ni dans le cahier ni dans les soldes. Une fois payé, cliquez sur « Payée » : la dépense entre dans le cahier à la date du paiement.${w?" Si le paiement est déjà arrivé par l'import du relevé, « C'est celle-ci » remplace la ligne du relevé par le détail par poste, sans compter deux fois.":""}</p>
    <div class="scroll"><table><thead><tr><th>Date</th>${ev?"":"<th>Événement</th>"}<th>Intitulé</th><th class="r">Montant</th><th></th></tr></thead><tbody>${lots.map(L=>{const m=w?arMatch(L):null, e=L.first;return `<tr>
      <td class="num small">${fdate(e.date)}</td>${ev?"":`<td class="small">${esc(e.evenement||"")}</td>`}
      <td>${esc(L.label)}${L.items.length>1?`<div class="small muted">${L.items.map(x=>`${esc(x.poste||"Divers")} ${fm(arAmt(x))}`).join(" · ")}</div>`:e.commentaire?`<div class="small muted">${esc(e.commentaire.slice(0,160))}</div>`:""}${m?`<div class="small">Paiement trouvé dans le cahier : ${fdate(m.date)} · ${esc(m.designation||"")} <button type="button" class="mini" data-armatch="${esc(L.key)}" data-arop="${esc(m.id)}">C'est celle-ci</button></div>`:""}</td>
      <td class="r num"><b>${fm(Math.abs(L.tot))}</b></td>
      <td style="white-space:nowrap">${w?`<button type="button" class="mini primary" data-arpay="${esc(L.key)}">Payée</button>${L.items.map((x,i)=>`<button type="button" class="mini" data-aredit="${esc(x.id)}" title="Modifier ${esc(x.poste||x.designation)}">${L.items.length>1?"Modifier "+(i+1):"Modifier"}</button>`).join("")}`:""}</td></tr>`;}).join("")}</tbody></table></div></div>`;
}
function openArPay(key){
  const L=arLots("").find(x=>x.key===key); if(!L)return; arPaying=L; const e=L.first;
  $("apyInfo").textContent=`${e.evenement} · ${L.label}${L.items.length>1?` (${L.items.length} postes)`:""}`;
  $("apyDate").value=today(); $("apyAcc").value=e.compte==="LA"?"LA":"CC"; $("apyType").innerHTML=typeOptions(e.type||"CB");
  $("apyAmt").value=dec(Math.abs(L.tot)); $("apyDes").value=L.label; $("apyErr").hidden=true; $("dlgAPay").showModal();
}
$("fAPay").addEventListener("submit",async ev=>{
  ev.preventDefault(); const L=arPaying; if(!L)return;
  const amt=round2(parseNum($("apyAmt").value)); if(!(amt>0)){$("apyErr").textContent="Le montant doit être positif.";$("apyErr").hidden=false;return;}
  const diff=round2(amt-Math.abs(L.tot)), des=$("apyDes").value.trim()||L.label, base={statut:"",date:$("apyDate").value||today(),compte:$("apyAcc").value,type:$("apyType").value,pointe:false};
  const ops=L.items.map((x,i)=>{const v=round2(Math.abs(arAmt(x))+(i===0?diff:0)), rec=(+x.recette||0)>0;
    return {t:"update",col:"ecritures",id:x.id,data:Object.assign({},base,{designation:L.items.length>1?`${des} – ${x.poste||"Divers"}`:des,recette:rec?v:0,depense:rec?0:v})};});
  if(ops.some(o=>(o.data.recette||o.data.depense)<0)){$("apyErr").textContent="Montant trop faible par rapport au détail : corrigez les lignes avec « Modifier ».";$("apyErr").hidden=false;return;}
  if(await run(store.commit(ops,{action:"Paiement",texte:`Payée le ${fdate(base.date)} : ${L.first.evenement} · ${des} · ${fm(amt)}${diff?` (écart ${fm(diff)} avec le montant prévu)`:""}`}),`Payée : ${fm(amt)} entre dans le cahier.`))$("dlgAPay").close();
});
document.addEventListener("click",async ev=>{
  const t=ev.target.closest("[data-arpay],[data-aredit],[data-armatch]"); if(!t)return;
  if(t.dataset.arpay){openArPay(t.dataset.arpay);return;}
  if(t.dataset.aredit){openEcriture(t.dataset.aredit);return;}
  const L=arLots("").find(x=>x.key===t.dataset.armatch), o=S.ecr.find(x=>x.id===t.dataset.arop); if(!L||!o)return;
  const one=L.items.length===1;
  if(!await ask(`Le paiement de « ${L.label} » (${fm(Math.abs(L.tot))}) est déjà dans le cahier :\n${resume(o)}\n\n${one?"La dépense reprend la date, le compte, le moyen de paiement et la vérification de cette ligne, qui est remplacée.":`Cette ligne est remplacée par le détail par poste (${L.items.map(x=>x.poste||"Divers").join(", ")}), avec la même date, le même compte, le même moyen de paiement et la même vérification.`}`,"C'est celle-ci"))return;
  const keep={statut:"",date:o.date||L.first.date,compte:o.compte||"CC",type:o.type||"",pointe:!!o.pointe};
  if(o.releveRef)keep.releveRef=o.releveRef;
  const ops=L.items.map(x=>({t:"update",col:"ecritures",id:x.id,data:Object.assign({},keep,o.commentaire?{commentaire:(String(x.commentaire||"")+" · "+o.commentaire).slice(0,400)}:{})}));
  ops.push({t:"delete",col:"ecritures",id:o.id});
  await run(store.commit(ops,{action:"Paiement",texte:`« ${L.label} » rapprochée du paiement ${resume(o)}`}),"Rapproché : le paiement n'est compté qu'une fois, avec le détail par poste.");
});

/* ================= caisse d'un événement ================= */
let qEditing=null;
function openFond(name){
  const t=today(), opts=evList().filter(x=>!HORS_RE.test(x.name)&&(isOpen(x)||(x.ev&&x.ev.upcoming)||(x.managed&&x.managed.debut&&(x.managed.fin||x.managed.debut)>=t))).map(x=>x.name);
  if(name&&!opts.includes(name))opts.unshift(name);
  if(!opts.length){flash("Créez d'abord l'événement : le fond de caisse s'y rattache.",true);return;}
  const nx=name||evList().filter(x=>opts.includes(x.name)&&x.managed&&x.managed.debut&&x.managed.debut>=t).sort((a,b)=>a.managed.debut.localeCompare(b.managed.debut)).map(x=>x.name)[0]||opts[0];
  $("fdEvt").innerHTML=opts.map(n=>`<option ${n===nx?"selected":""}>${esc(n)}</option>`).join("");
  $("fdAmt").value="";$("fdDate").value=t;$("fdAcc").value="CC";$("fdDes").value="Retrait fond de caisse";$("dlgF").showModal();
}
$("cFond").onclick=()=>openFond(FICHE||curEv);
$("fF").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const amt=round2(parseNum($("fdAmt").value)); if(!(amt>0)){flash("Le montant doit être positif.",true);return;}
  const d={compte:$("fdAcc").value,date:$("fdDate").value,evenement:$("fdEvt").value,designation:$("fdDes").value.trim(),recette:0,depense:amt,type:"Retrait",commentaire:"",pointe:false,poste:"Fond de caisse"};
  if(await run(store.commit([opNewEcr(d)],{action:"Création",texte:resume(d)}),`Fond de caisse de ${fm(amt)} enregistré pour ${d.evenement}.`))$("dlgF").close();
});
function qTotal(set){
  let t=0; document.querySelectorAll("#qGrid [data-den]").forEach(i=>{t+=(+i.dataset.den)*(parseInt(i.value)||0);}); t=round2(t);
  $("qTot").textContent=fm(t);
  if(set&&t>0)$("qMont").value=String(round2(t-parseNum($("qFond").value))).replace(".",",");
}
function openComptage(id){
  if(!curEv)return;
  qEditing=id?caisseOf(curEv).sessions.find(s=>s.id===id):null;
  const s=qEditing||{libelle:"",date:today(),activite:"Buvette & caisse",montant:0,cb:0,fond:0,detail:{}};
  $("qLib").value=s.libelle||""; $("qDate").value=s.date||today();
  $("qAct").innerHTML=CAISSE_ACT.map(v=>`<option ${v===s.activite?"selected":""}>${esc(v)}</option>`).join("");
  $("qGrid").innerHTML=DENOMS.map(d=>{const k=String(Math.round(d*100));return `<label>${d>=5?"Billet":"Pièce"} de ${d.toLocaleString("fr-FR")} €<input type="number" min="0" step="1" inputmode="numeric" data-den="${d}" data-k="${k}" value="${(s.detail||{})[k]||""}"></label>`;}).join("");
  $("qFond").value=dec(s.fond); $("qMont").value=dec(s.montant); $("qCb").value=dec(s.cb);
  qTotal(false); $("qDel").hidden=!qEditing; $("qErr").hidden=true; $("dlgQ").showModal();
}
$("cCompt").onclick=()=>openComptage(null);
$("qGrid").addEventListener("input",()=>qTotal(true)); $("qFond").addEventListener("input",()=>qTotal(true));
async function saveSessions(list,texte,msg){return run(store.commit([{t:"set",col:"caisses",id:slug(curEv),data:{evenement:curEv,sessions:list}}],{action:"Caisse",texte}),msg);}
$("fQ").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const mont=round2(parseNum($("qMont").value));
  if(!(mont>=0)||$("qMont").value.trim()===""){$("qErr").textContent="Saisissez la recette en espèces, ou le détail des billets.";$("qErr").hidden=false;return;}
  const detail={}; document.querySelectorAll("#qGrid [data-den]").forEach(i=>{const q=parseInt(i.value)||0;if(q>0)detail[i.dataset.k]=q;});
  const s={id:qEditing?qEditing.id:"s"+Date.now().toString(36),libelle:$("qLib").value.trim(),date:$("qDate").value,activite:$("qAct").value,montant:mont,cb:round2(parseNum($("qCb").value)),fond:round2(parseNum($("qFond").value)),detail};
  const list=caisseOf(curEv).sessions.filter(x=>x.id!==s.id).concat([s]);
  if(await saveSessions(list,`${curEv} : comptage « ${s.libelle} » ${fm(s.montant)}`,"Comptage enregistré."))$("dlgQ").close();
});
$("qDel").onclick=async()=>{
  const s=qEditing; $("dlgQ").close();
  if(s&&await ask(`Supprimer le comptage « ${s.libelle} » (${fm(+s.montant||0)}) ?`,"Supprimer"))
    await saveSessions(caisseOf(curEv).sessions.filter(x=>x.id!==s.id),`${curEv} : comptage « ${s.libelle} » supprimé`,"Comptage supprimé.");
};
function pdCalc(){const a=parseNum($("pdAmt").value), f=Math.min(a,Math.max(0,parseNum($("pdFond").value)));$("pdRest").textContent=`Seront créées : retour du fond de caisse ${fm(Math.max(0,f))} et recette ${fm(Math.max(0,a-f))}.`;}
$("cDepot").onclick=()=>{
  if(!curEv)return;
  const c=caisseOf(curEv), fondDue=Math.max(0,round2(c.fonds-c.retours));
  $("pdEvt").textContent=curEv; $("pdDate").value=today(); $("pdAcc").value="CC";
  $("pdAmt").value=c.sessions.length&&c.reste>0?dec(c.reste):"";
  $("pdFond").value=dec(fondDue); $("pdFondInfo").textContent=fondDue?`Fond de caisse pas encore redéposé : ${fm(fondDue)}`:"";
  const acts=c.sessions.map(s=>s.activite), top=acts.sort((a,b)=>acts.filter(x=>x===b).length-acts.filter(x=>x===a).length)[0]||"Buvette & caisse";
  $("pdPoste").innerHTML=CAISSE_ACT.map(v=>`<option ${v===top?"selected":""}>${esc(v)}</option>`).join("");
  $("pdDes").value=("Dépôt espèces"+(c.sessions.length?" – "+c.sessions.map(s=>s.libelle).filter(Boolean).join(", "):"")).slice(0,120);
  $("pdErr").hidden=true; pdCalc(); $("dlgP").showModal();
};
$("fP").addEventListener("input",pdCalc);
$("fP").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const a=round2(parseNum($("pdAmt").value)), f=round2(Math.min(a,Math.max(0,parseNum($("pdFond").value))));
  if(!(a>0)){$("pdErr").textContent="Le montant déposé doit être positif.";$("pdErr").hidden=false;return;}
  const base={compte:$("pdAcc").value,date:$("pdDate").value,evenement:curEv,depense:0,type:"Dépôt",commentaire:"",pointe:false};
  const ops=[], jr=[];
  if(f>0){const d=Object.assign({},base,{designation:"Retour fond de caisse",recette:f,poste:"Fond de caisse"});ops.push(opNewEcr(d,0));jr.push({action:"Création",texte:resume(d)});}
  if(a-f>0.005){const d=Object.assign({},base,{designation:$("pdDes").value.trim()||"Dépôt espèces",recette:round2(a-f),poste:$("pdPoste").value});ops.push(opNewEcr(d,1));jr.push({action:"Création",texte:resume(d)});}
  if(await run(store.commit(ops,jr),"Dépôt enregistré."))$("dlgP").close();
});

/* ================= encarts publicitaires ================= */
let aEditing=null, payA=null;
$("aYear").addEventListener("change",e=>{aYear=+e.target.value;renderEncarts();});
$("aQ").addEventListener("input",renderEncarts);
function openAnn(id){
  aEditing=id?S.annonceurs.find(a=>a.id===id):null;
  const a=aEditing||{nom:"",contact:"",tel:"",email:"",note:"",encarts:{}}, c=(a.encarts||{})[aYear]||null;
  $("anTitle").textContent=aEditing?"Modifier l'annonceur":"Nouvel annonceur";
  $("anNom").value=a.nom||""; $("anContact").value=a.contact||""; $("anTel").value=a.tel||""; $("anMail").value=a.email||""; $("anNote").value=a.note||"";
  $("anYearL").textContent=aYear; $("anYearL2").textContent=aYear;
  $("anMont").value=c?dec(c.montant):""; $("anStat").value=c?c.statut:(aEditing?"":"relancer");
  $("anRef").value=a.referent||""; $("anLogo").checked=!!a.logo; $("anYearL3").textContent=aYear;
  $("anRefList").innerHTML=[...new Set(S.annonceurs.map(x=>x.referent).filter(Boolean))].sort().map(r=>`<option value="${esc(r)}">`).join("");
  $("anType").innerHTML=`<option value="">·</option>`+["Cheques","Virement","Espece","CB","Autre"].map(t=>`<option ${c&&c.type===t?"selected":""}>${t}</option>`).join("");
  $("anDate").value=(c&&c.date)||""; $("anCerfa").value=(c&&c.cerfa)||""; $("anCom").value=(c&&c.com)||"";
  $("anDel").hidden=!aEditing; $("anErr").hidden=true; $("dlgA").showModal(); $("anNom").focus();
}
$("aNew").onclick=()=>openAnn(null);
$("fA").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const nom=$("anNom").value.trim(); if(!nom){$("anErr").textContent="Saisissez le nom de l'annonceur.";$("anErr").hidden=false;return;}
  const enc=Object.assign({},(aEditing&&aEditing.encarts)||{}), st=$("anStat").value;
  if(st)enc[aYear]=Object.assign({},enc[aYear]||{},{montant:round2(parseNum($("anMont").value)),statut:st,type:$("anType").value,date:$("anDate").value||null,cerfa:$("anCerfa").value,com:$("anCom").value.trim()}); else delete enc[aYear];
  const old=aEditing&&aEditing.logo, logo=old&&typeof old==="object"?old:$("anLogo").checked;
  const data=Object.assign(aEditing?annData(aEditing):{},{nom,contact:$("anContact").value.trim(),tel:$("anTel").value.trim(),email:$("anMail").value.trim(),note:$("anNote").value.trim(),referent:$("anRef").value.trim(),logo,encarts:enc,
    forme:$("anForme").value.trim(),siren:$("anSiren").value.replace(/\s+/g,""),adrNum:$("anNum").value.trim(),adrRue:$("anRue").value.trim(),adrCp:$("anCp").value.trim(),adrVille:$("anVille").value.trim(),nomLegal:$("anNomLegal").value.trim()});
  if(await run(store.commit([{t:"set",col:"annonceurs",id:aEditing?aEditing.id:store.newId("annonceurs"),data}],{action:"Encarts",texte:`${nom} : fiche ${aEditing?"modifiée":"créée"}${st?`, encart ${aYear} ${ast(st)[0].toLowerCase()} ${fm(enc[aYear].montant)}`:""}`}),"Annonceur enregistré."))$("dlgA").close();
});
$("anDel").onclick=async()=>{
  const a=aEditing; $("dlgA").close();
  if(a&&await ask(`Supprimer l'annonceur ${a.nom} et son historique d'encarts ? Les opérations du cahier sont conservées.`,"Supprimer"))
    await run(store.commit([{t:"delete",col:"annonceurs",id:a.id}],{action:"Encarts",texte:`${a.nom} : annonceur supprimé`}),"Annonceur supprimé.");
};
function openPay(id){
  payA=S.annonceurs.find(a=>a.id===id); if(!payA)return;
  const c=(payA.encarts||{})[aYear], p=(payA.encarts||{})[aYear-1];
  $("apNom").textContent=`${payA.nom} · encart ${aYear}`; $("apEvt").textContent="ENCART PUB "+aYear;
  $("apAmt").value=c&&+c.montant?dec(c.montant):p&&+p.montant?dec(p.montant):"";
  $("apDate").value=today(); $("apType").innerHTML=typeOptions("Cheques"); $("apAcc").value="CC"; $("apCom").value=""; $("apCreate").checked=true; $("apErr").hidden=true;
  $("dlgA2").showModal();
}
$("fA2").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const amt=round2(parseNum($("apAmt").value)); if(!(amt>0)){$("apErr").textContent="Le montant doit être positif.";$("apErr").hidden=false;return;}
  const ops=[], date=$("apDate").value, create=$("apCreate").checked; let eid=null;
  if(create){const o=opNewEcr({compte:$("apAcc").value,date,evenement:"ENCART PUB "+aYear,designation:"Encart "+payA.nom,recette:amt,depense:0,type:$("apType").value,commentaire:$("apCom").value.trim(),pointe:false,poste:"Encarts publicitaires"});eid=o.id;ops.push(o);}
  const enc=Object.assign({},payA.encarts||{}); enc[aYear]=Object.assign({},enc[aYear]||{},{montant:amt,statut:"paye",date,ecriture:eid,type:$("apType").value,cerfa:(enc[aYear]||{}).cerfa||"afaire"});
  ops.push({t:"update",col:"annonceurs",id:payA.id,data:{encarts:enc}});
  if(await run(store.commit(ops,{action:"Encarts",texte:`${payA.nom} : encart ${aYear} payé ${fm(amt)}${create?", opération créée":""}`}),`Encart de ${payA.nom} encaissé.`))$("dlgA2").close();
});
$("aRenew").onclick=async()=>{
  const y=aYear, py=y-1, list=S.annonceurs.filter(a=>{const p=(a.encarts||{})[py];return p&&["paye","promis"].includes(p.statut)&&!(a.encarts||{})[y];});
  if(!list.length)return;
  if(!await ask(`Reconduire ${list.length} annonceur(s) de ${py} en ${y} ? Ils passent « À relancer » avec le montant de ${py}, et gardent leur responsable au comité.`,"Reconduire"))return;
  const ops=list.map(a=>{const enc=Object.assign({},a.encarts);enc[y]={montant:+enc[py].montant||0,statut:"relancer"};return {t:"update",col:"annonceurs",id:a.id,data:{encarts:enc}};});
  await run(store.commit(ops,{action:"Encarts",texte:`${list.length} annonceurs reconduits de ${py} en ${y}`}),`${list.length} annonceur(s) à relancer pour ${y}.`);
};
$("aSeed").onclick=async()=>{
  const by=new Map(S.annonceurs.map(a=>[strip(a.nom),Object.assign({},a,{encarts:Object.assign({},a.encarts||{})})]));
  const touched=new Set(), created=new Set();
  for(const l of M.lines.filter(isEncartLine)){
    const nom=annName(l.des), k=strip(nom), y=l.year; if(!y)continue;
    let a=by.get(k);
    if(!a){a={id:store.newId("annonceurs"),nom,contact:"",tel:"",email:"",note:/[\/+,&]| et /i.test(nom)?"Repris du cahier : plusieurs annonceurs sur une même ligne, à séparer.":"Repris du cahier.",encarts:{}};by.set(k,a);created.add(k);}
    const c=a.encarts[y], tk=k+"|"+y;
    if(c&&c.ecriture===l.id)continue;
    if(c&&!touched.has(tk))continue;
    a.encarts[y]=touched.has(tk)?{montant:round2((+c.montant||0)+l.rec),statut:"paye",date:c.date,ecriture:c.ecriture}:{montant:l.rec,statut:"paye",date:l.iso,ecriture:l.id};
    touched.add(tk);
  }
  const keys=new Set([...touched].map(x=>x.split("|")[0]));
  if(!keys.size){flash("Tous les encarts du cahier sont déjà repris.");return;}
  if(!await ask(`Reprendre ${keys.size} annonceur(s) depuis les opérations « ENCART PUB » (dont ${created.size} nouveaux) ? Vérifiez ensuite les lignes qui regroupent plusieurs annonceurs.`,"Reprendre"))return;
  const ops=[...keys].map(k=>{const a=by.get(k);return {t:"set",col:"annonceurs",id:a.id,data:annData(a)};});
  await run(store.commit(ops,{action:"Encarts",texte:`${keys.size} annonceurs repris du cahier`}),`${keys.size} annonceur(s) repris du cahier.`);
};
$("aCopy").onclick=async()=>{
  const y=aYear, l=S.annonceurs.filter(a=>((a.encarts||{})[y]||{}).statut==="relancer");
  if(!l.length){flash(`Aucun annonceur à relancer pour ${y}.`);return;}
  const g=new Map(); for(const a of l.sort((x,z)=>String(x.nom).localeCompare(String(z.nom),"fr"))){const k=a.referent||"Sans responsable";if(!g.has(k))g.set(k,[]);g.get(k).push(a);}
  const txt=`Encarts ${y} à relancer\n`+[...g.entries()].sort((x,z)=>x[0].localeCompare(z[0],"fr")).map(([k,ls])=>`\n${k} :\n`+ls.map(a=>"- "+[a.nom,a.contact,a.tel,a.email,+a.encarts[y].montant?fm(+a.encarts[y].montant):""].filter(Boolean).join(" — ")).join("\n")).join("\n");
  try{await navigator.clipboard.writeText(txt);flash(`${l.length} annonceur(s) copié(s) : collez la liste dans un courriel ou un message.`);}catch(e){flash("La copie a été refusée par le navigateur.",true);}
};

/* ---------- encarts : import et export de la liste Excel du bureau ---------- */
const CERFA={mail:["Reçu envoyé par mail","good"],papier:["Reçu remis papier","good"],refuse:["Ne veut pas de reçu","neutral"],afaire:["Reçu à faire","warn"]};
const annKey=s=>strip(s).replace(/[^a-z0-9]/g,"");
const normType=s=>{s=strip(s);return !s?"":/esp/.test(s)?"Espece":/ch[eè]q/.test(s)?"Cheques":/vir/.test(s)?"Virement":/cb|carte/.test(s)?"CB":"Autre";};
const normCerfa=s=>{s=strip(s);return !s?"":/mail/.test(s)?"mail":/papier/.test(s)?"papier":/ne veu|refus|non/.test(s)?"refuse":"";};
const GENERIC=new Set(["sarl","sas","eurl","encart","encarts","pub","boulangerie","restaurant","cafe","garage","maison","atelier","pizza","assurance","les","la","le","de","du","des","et","chez","pays"]);
function cahierMatch(nom,y,montant,used){
  const toks=strip(nom).split(/[^a-z0-9]+/).filter(t=>t.length>=3&&!GENERIC.has(t));
  return M.lines.find(l=>isEncartLine(l)&&l.year===y&&!used.has(l.id)&&Math.abs(l.rec-montant)<0.005&&toks.some(t=>strip(l.des).includes(t)));
}
let AIMP=null;
$("aFile").addEventListener("change",async e=>{
  const f=e.target.files[0]; e.target.value=""; if(!f)return;
  try{
    const rows=await readTable(f);
    let h=-1; for(let i=0;i<Math.min(rows.length,15);i++){if((rows[i]||[]).some(c=>/^(societe|annonceur|entreprise)$/.test(strip(c))) ){h=i;break;}}
    if(h<0)throw new Error("Colonne « Société » introuvable dans le fichier.");
    const H=rows[h].map(c=>c==null?"":String(c)), S2=H.map(strip), col=re=>S2.findIndex(c=>re.test(c));
    const ci={nom:col(/^(societe|annonceur|entreprise)$/),qui:col(/qui/),type:col(/type/),date:col(/recu le|paiement recu|date/),cerfa:col(/cerfa|recu fiscal/),com:col(/commentaire|note/),logo:col(/logo/),mail:col(/^mail|e-mail|courriel/)};
    const yc=H.map((c,i)=>{const m=/(20\d\d)/.exec(c);return m&&i!==ci.date?[i,+m[1]]:null;}).filter(Boolean);
    if(!yc.length)throw new Error("Aucune colonne d'année (2025, ENCART 2026…) trouvée.");
    const Y=Math.max(...yc.map(x=>x[1])), g=(r,i)=>i>=0&&r[i]!=null?String(r[i]).trim():"";
    // colonne « Qui le fait ? » sans titre : la première colonne vide qui suit les années
    if(ci.qui<0){const last=Math.max(...yc.map(x=>x[0]));for(let i=last+1;i<H.length;i++){if(!S2[i]){ci.qui=i;break;}if(i===ci.type)break;}}
    const items=[];
    for(const r of rows.slice(h+1)){
      const nom=g(r,ci.nom); if(!nom)continue; if(/^total/i.test(nom))break;
      const yrs={}; for(const [i,y] of yc){const v=r[i];if(v!=null&&String(v).trim()!=="")yrs[y]=round2(parseNum(v));}
      const relance=r.some(c=>/relance/i.test(String(c||"")));
      items.push({nom,qui:g(r,ci.qui),type:normType(g(r,ci.type)),date:parseDate(ci.date>=0?r[ci.date]:null),cerfa:normCerfa(g(r,ci.cerfa)),com:[g(r,ci.com),relance?"Relance mail faite":""].filter(Boolean).join(" · "),logo:/ok|oui/i.test(g(r,ci.logo)),mail:g(r,ci.mail),yrs});
    }
    if(!items.length)throw new Error("Aucun annonceur trouvé.");
    // fusion avec les annonceurs existants
    const by=new Map(S.annonceurs.map(a=>[annKey(a.nom),JSON.parse(JSON.stringify(a))])), used=new Set(), st={new:0,upd:0,paye:0,promis:0,refuse:0,relancer:0,cah:0}, touched=new Set();
    S.annonceurs.forEach(a=>Object.values(a.encarts||{}).forEach(c=>{if(c&&c.ecriture)used.add(c.ecriture);}));
    for(const x of items){
      const k=annKey(x.nom); let a=by.get(k);
      if(!a){a={id:store.newId("annonceurs"),nom:x.nom,contact:"",tel:"",email:"",note:"",encarts:{}};by.set(k,a);st.new++;} else st.upd++;
      a.encarts=a.encarts||{};
      if(x.qui)a.referent=x.qui; if(x.mail&&!a.email)a.email=x.mail; if(x.logo)a.logo=true;
      for(const [ys,v] of Object.entries(x.yrs)){const y=+ys;if(y===Y)continue;if(a.encarts[y])continue;a.encarts[y]=v>0?{montant:v,statut:"paye"}:{montant:0,statut:"refuse"};}
      const v=x.yrs[Y], prev=x.yrs[Y-1]!=null?x.yrs[Y-1]:((a.encarts[Y-1]||{}).montant||0), old=a.encarts[Y]||{};
      let c=null;
      if(v>0){
        c={montant:v,statut:x.date?"paye":"promis",date:x.date||old.date||null,type:x.type||old.type||"",cerfa:x.cerfa||old.cerfa||(x.date?"afaire":""),com:x.com||old.com||"",ecriture:old.ecriture||null};
        if(!c.ecriture){const l=cahierMatch(x.nom,Y,v,used);if(l){c.ecriture=l.id;used.add(l.id);st.cah++;if(c.statut!=="paye"){c.statut="paye";c.date=l.iso;c.com=[c.com,"paiement retrouvé au cahier"].filter(Boolean).join(" · ");}}}
      } else if(v===0||/ne le prend plus|pas cette ann|plus d'encart/i.test(x.com)) c={montant:0,statut:"refuse",com:x.com};
      else if(x.qui||a.referent) c={montant:+prev||0,statut:"relancer",com:x.com};
      if(c){a.encarts[Y]=c;st[c.statut]++;}
      touched.add(k);
    }
    AIMP={name:f.name,Y,ops:[...touched].map(k=>{const a=by.get(k);return {t:"set",col:"annonceurs",id:a.id,data:Object.assign(annData(a),{contact:a.contact||"",tel:a.tel||"",email:a.email||"",note:a.note||"",referent:a.referent||"",logo:a.logo||false})};}),items:items.length};
    const payeT=sumOf([...touched].map(k=>by.get(k)).filter(a=>(a.encarts[Y]||{}).statut==="paye"),a=>+a.encarts[Y].montant||0);
    const ev=M.events.find(e=>e.name==="ENCART PUB "+Y), cah=sumOf(M.lines.filter(l=>isEncartLine(l)&&l.year===Y),l=>l.rec);
    $("aiInfo").innerHTML=`<b>${esc(f.name)}</b> : liste ${Y}, ${items.length} annonceur(s) (${st.new} nouveau(x), ${st.upd} déjà connu(s)).<br>
      Encarts ${Y} : <b>${st.paye}</b> payé(s) pour ${fm(payeT)}, ${st.promis} promis, ${st.relancer} à relancer, ${st.refuse} refusé(s).${st.cah?` ${st.cah} paiement(s) retrouvé(s) au cahier.`:""}<br>
      Au cahier, « Encarts publicitaires » ${Y} : ${fm(cah)}${Math.abs(cah-payeT)<0.005?` <span class="pill good">identique</span>`:` <span class="pill warn">écart ${sg(cah-payeT)}</span>`}.`;
    $("dlgAI").showModal();
  }catch(err){flash(err.message||"Fichier illisible.",true);}
});
$("fAI").addEventListener("submit",async ev=>{
  ev.preventDefault(); const X=AIMP; if(!X)return;
  if(await run(store.commit(X.ops,{action:"Encarts",texte:`${X.name} : liste des encarts ${X.Y} importée (${X.items} annonceurs)`}),`Liste ${X.Y} importée.`)){$("dlgAI").close();aYear=X.Y;AIMP=null;}
});
$("aExport").onclick=()=>{
  const y=aYear, py=y-1, en=(a,yy)=>(a.encarts||{})[yy];
  const all=S.annonceurs.slice().sort((a,b)=>{const o=x=>{const c=en(x,y);return c?({paye:0,promis:1,relancer:2,refuse:4}[c.statut]??3):3;};return o(a)-o(b)||String(a.nom).localeCompare(String(b.nom),"fr");});
  const aoa=[[`ENCARTS PUBLICITAIRES ${y}`],["N°","SOCIETE",String(py),String(y),"Statut "+y,"Qui le fait ?","Type Paiement","Paiement recu le","CERFA","Commentaire","LOGO STOCKE","Mail","Contact","Téléphone"]];
  all.forEach((a,i)=>{const c=en(a,y),p=en(a,py);aoa.push([i+1,a.nom,p?+p.montant||0:null,c?+c.montant||0:null,c?ast(c.statut)[0]:"",a.referent||"",c&&c.type||"",c&&c.date?fdate(c.date):"",c&&c.cerfa?CERFA[c.cerfa][0]:"",c&&c.com||"",a.logo?"OK":"",a.email||"",a.contact||"",a.tel||""]);});
  aoa.push([null,"TOTAL",sumOf(all,a=>+((en(a,py)||{}).montant)||0),sumOf(all,a=>+((en(a,y)||{}).montant)||0)]);
  const wb=XLSX.utils.book_new(), ws=XLSX.utils.aoa_to_sheet(aoa); ws["!cols"]=[5,32,9,9,13,14,13,14,20,40,10,32,18,14].map(w=>({wch:w}));
  XLSX.utils.book_append_sheet(wb,ws,"Encarts "+y);
  download(new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),`Liste_Encart_PUB_${y}.xlsx`);
};
$("aRef").addEventListener("change",renderEncarts);

/* ================= relevé bancaire ================= */
let REL=null;
$("relFile").addEventListener("change",async e=>{
  const f=e.target.files[0]; e.target.value=""; if(!f)return;
  try{const rows=await readTable(f); if(!rows.length)throw new Error("Le fichier est vide."); REL={name:f.name,rows,map:detectMap(rows)}; openRelMap();}
  catch(err){flash(err.message||"Relevé illisible.",true);}
});
function colOpts(cur){
  const h=REL.map.head>=0?(REL.rows[REL.map.head]||[]):[], n=Math.max(1,...REL.rows.slice(0,80).map(r=>r.length));
  let o=`<option value="-1">—</option>`;
  for(let i=0;i<n;i++)o+=`<option value="${i}" ${i===cur?"selected":""}>${esc(h[i]?String(h[i]).slice(0,30):"Colonne "+(i+1))}</option>`;
  return o;
}
function openRelMap(){
  const m=REL.map;
  $("rmFile").textContent=REL.name; $("rmHead").value=m.head+1; $("rmAcc").value=$("rAcc").value;
  for(const [id,k] of [["rmDate","date"],["rmLib","lib"],["rmDeb","deb"],["rmCre","cre"],["rmMnt","mnt"]])$(id).innerHTML=colOpts(m[k]);
  relPreview(); $("dlgR1").showModal();
}
function relPreview(){
  REL.map={head:(parseInt($("rmHead").value)||0)-1,date:+$("rmDate").value,lib:+$("rmLib").value,deb:+$("rmDeb").value,cre:+$("rmCre").value,mnt:+$("rmMnt").value};
  const ls=bankLines(REL.rows,REL.map); REL.lines=ls;
  const d1=ls.length?ls.reduce((a,b)=>b.iso<a?b.iso:a,ls[0].iso):null, d2=ls.length?ls.reduce((a,b)=>b.iso>a?b.iso:a,ls[0].iso):null;
  $("rmCount").textContent=`${ls.length} opération(s) lue(s)`+(ls.length?` du ${fdate(d1)} au ${fdate(d2)}`:"");
  $("rmPrev").innerHTML=`<thead><tr><th>Date</th><th>Libellé</th><th class="r">Montant</th></tr></thead><tbody>${ls.slice(0,6).map(b=>`<tr><td class="num">${fdate(b.iso)}</td><td class="small">${esc(b.lib)}</td><td class="r num ${cls(b.amt)}">${sg(b.amt)}</td></tr>`).join("")||`<tr><td colspan="3" class="muted">Aucune opération lue : vérifiez la ligne des titres et les colonnes.</td></tr>`}</tbody>`;
  $("rmGo").disabled=!ls.length;
}
$("fR1").addEventListener("change",e=>{if(e.target.id!=="rmAcc")relPreview();});
$("rmHead").addEventListener("input",()=>{const h=(parseInt($("rmHead").value)||0)-1;REL.map.head=h;for(const id of ["rmDate","rmLib","rmDeb","rmCre","rmMnt"]){const v=+$(id).value;$(id).innerHTML=colOpts(v);}relPreview();});
const relRef=(acc,b)=>`${acc}|${b.iso}|${b.amt.toFixed(2)}|${strip(b.lib).slice(0,60)}`;
function buildRelItems(){
  const acc=REL.acc, used=new Set(), pool=S.ecr.filter(e=>(e.compte==="LA"?"LA":"CC")===acc);
  REL.items=REL.lines.slice().sort((a,b)=>a.iso.localeCompare(b.iso)).map(b=>{
    const ref=relRef(acc,b), it={iso:b.iso,amt:b.amt,lib:b.lib,ref,check:true,state:"new",match:null};
    let m=pool.find(e=>e.releveRef===ref&&!used.has(e.id));
    if(!m){
      const t=Date.parse(b.iso), want=Math.abs(b.amt);
      const c=pool.filter(e=>!used.has(e.id)&&e.date&&Math.abs(Date.parse(e.date)-t)<=7*864e5&&(b.amt>0?Math.abs((+e.recette||0)-want)<0.005:Math.abs((+e.depense||0)-want)<0.005));
      c.sort((x,y)=>(!!x.pointe-!!y.pointe)||Math.abs(Date.parse(x.date)-t)-Math.abs(Date.parse(y.date)-t));
      m=c[0];
    }
    if(m){used.add(m.id);it.match=m;it.state=m.pointe?"done":"point";it.check=!m.pointe;}
    else{it.evt=suggestEvent(b.iso,b.lib);it.des=cleanLib(b.lib);it.type=typeFromLib(b.lib);it.poste="";}
    return it;
  });
}
const relAuto=x=>classify({acc:REL.acc,iso:x.iso,evt:x.evt||"",des:x.des||x.lib,rec:x.amt>0?x.amt:0,dep:x.amt<0?-x.amt:0,type:x.type,com:"",poste:""}).cat;
function relSum(){const it=REL.items;$("r2Sum").textContent=`${it.filter(x=>x.check&&x.state==="new").length} opération(s) à créer, ${it.filter(x=>x.check&&x.state==="point").length} à vérifier`;}
function renderRelReview(){
  const it=REL.items, hide=$("r2Hide").checked, n={new:0,point:0,done:0}; it.forEach(x=>n[x.state]++);
  $("r2Head").textContent=`${REL.name} · ${REL.acc==="LA"?"Livret A":"Compte courant"} · ${it.length} opérations`;
  $("r2Tiles").innerHTML=`<span class="pill neutral">${n.new} nouvelle(s)</span> <span class="pill warn">${n.point} à vérifier</span> <span class="pill good">${n.done} déjà vérifiée(s)</span>`;
  const rows=it.map((x,i)=>{
    if(hide&&x.state==="done")return "";
    const st=x.state==="new"?`<span class="pill neutral">Nouvelle</span>`:x.state==="point"?`<span class="pill warn">À vérifier</span>`:`<span class="pill good">Déjà vérifiée</span>`;
    const right=x.state==="new"
      ?`<td><select class="evsel ${x.check&&!x.evt?"req":""}" data-ri="${i}" data-rk="evt" aria-label="Événement">${eventOptions(x.evt,x.iso)}</select></td><td><input type="text" data-ri="${i}" data-rk="des" value="${esc(x.des)}" aria-label="Intitulé" style="min-width:200px"></td><td><select data-ri="${i}" data-rk="poste" aria-label="Poste">${posteOptions(relAuto(x),x.poste)}</select></td>`
      :`<td colspan="3" class="small">${esc(x.match.evenement)} · ${esc(x.match.designation)} <span class="muted">(${fdate(x.match.date)})</span></td>`;
    return `<tr><td><input type="checkbox" data-ri="${i}" data-rk="check" ${x.check?"checked":""} ${x.state==="done"?"disabled":""} aria-label="Retenir"></td><td class="num small">${fdate(x.iso)}</td><td class="small" style="max-width:280px">${esc(x.lib)}</td><td class="r num ${cls(x.amt)}">${sg(x.amt)}</td><td>${st}</td>${right}</tr>`;
  }).join("");
  $("r2Table").innerHTML=`<thead><tr><th></th><th>Date</th><th>Libellé de la banque</th><th class="r">Montant</th><th>État</th><th>Événement</th><th>Intitulé</th><th>Poste</th></tr></thead><tbody>${rows||`<tr><td colspan="8" class="muted">Rien à afficher.</td></tr>`}</tbody>`;
  $("r2Table").querySelectorAll("select[data-rk=evt]").forEach(s=>{const x=REL.items[+s.dataset.ri];s.value=normEv(x.evt);s.dataset.prev=s.value;});
  relSum(); $("r2Err").hidden=true;
}
$("fR1").addEventListener("submit",e=>{
  e.preventDefault(); relPreview(); if(!REL.lines.length)return;
  REL.acc=$("rmAcc").value; $("dlgR1").close(); buildRelItems();
  setEv($("r2Evt"),"",today()); $("r2Hide").checked=true; renderRelReview(); $("dlgR2").showModal();
});
$("r2Table").addEventListener("change",e=>{
  const t=e.target, i=t.dataset.ri; if(i==null)return;
  const x=REL.items[+i], k=t.dataset.rk;
  if(k==="check"){x.check=t.checked;relSum();}
  else if(k==="evt"){if(t.value==="__new")return;x.evt=t.value;t.classList.remove("req");}
  else if(k==="poste")x.poste=t.value;
  else if(k==="des")x.des=t.value;
});
$("r2Table").addEventListener("input",e=>{const t=e.target;if(t.dataset.rk==="des")REL.items[+t.dataset.ri].des=t.value;});
$("r2Apply").onclick=()=>{const v=$("r2Evt").value;if(!v||v==="__new")return;REL.items.forEach(x=>{if(x.check&&x.state==="new")x.evt=v;});renderRelReview();};
$("r2Hide").onchange=renderRelReview;
$("fR2").addEventListener("submit",async e=>{
  e.preventDefault();
  const news=REL.items.filter(x=>x.check&&x.state==="new"), pts=REL.items.filter(x=>x.check&&x.state==="point");
  const miss=news.filter(x=>!x.evt||x.evt==="__new");
  if(miss.length){renderRelReview();$("r2Err").textContent=`${miss.length} nouvelle(s) opération(s) sans événement, encadrée(s) en rouge : choisissez-le ou décochez la ligne.`;$("r2Err").hidden=false;return;}
  if(!news.length&&!pts.length){$("dlgR2").close();return;}
  const ops=news.map((x,i)=>opNewEcr({compte:REL.acc,date:x.iso,evenement:x.evt,designation:(x.des||x.lib).trim(),recette:x.amt>0?x.amt:0,depense:x.amt<0?round2(-x.amt):0,type:x.type,commentaire:"Relevé : "+x.lib.slice(0,140),pointe:true,poste:x.poste||"",releveRef:x.ref},i))
    .concat(pts.map(x=>({t:"update",col:"ecritures",id:x.match.id,data:{pointe:true,releveRef:x.ref}})));
  if(await run(store.commit(ops,{action:"Import relevé",texte:`${REL.name} (${REL.acc==="LA"?"Livret A":"compte courant"}) : ${news.length} opérations créées, ${pts.length} vérifiées`}),`Relevé importé : ${news.length} opération(s) créée(s), ${pts.length} vérifiée(s).`))$("dlgR2").close();
});

/* ================= rapprochement ================= */
$("rBulk").onclick=async()=>{
  const until=$("rUntil").value, ls=rapLines().filter(l=>!l.pointe&&(!until||!l.iso||l.iso<=until));
  if(ls.length&&await ask(`Marquer comme vues en banque ${ls.length} opération(s) du ${$("rAcc").value==="LA"?"Livret A":"compte courant"}${until?" jusqu'au "+fdate(until):""} ?`,"Banque"))
    await run(store.commit(ls.map(l=>({t:"update",col:"ecritures",id:l.id,data:{pointe:true}})),{action:"Vérification",texte:`${ls.length} opérations vérifiées en une fois${until?" jusqu'au "+fdate(until):""}`}),"Opérations vérifiées.");
};
for(const id of ["rAcc","rAll","rUntil"])$(id).addEventListener("change",renderRap);
$("rRel").addEventListener("input",renderRap);

/* ================= import / sauvegarde ================= */
async function readFile(file){
  if(typeof XLSX==="undefined")throw new Error("La bibliothèque de lecture Excel n'a pas pu se charger. Vérifiez la connexion puis rechargez la page.");
  const wb=XLSX.read(await file.arrayBuffer(),{type:"array",raw:true});
  let names=wb.SheetNames.filter(n=>/courant|livret/i.test(n)); if(!names.length)names=[wb.SheetNames[0]];
  const rows=[]; let noDate=0;
  for(const n of names){
    const acc=/livret/i.test(n)?"LA":"CC";
    for(const r of XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:null})){
      if(!r||!r.length)continue;
      const R=round2(parseNum(r[3])), D=round2(parseNum(r[4]));
      if(!(R>0)&&!(D>0))continue;
      const date=parseDate(r[0]); if(!date)noDate++;
      const pv=String(r[7]==null?"":r[7]).trim(), pt=/^(oui|x|✓|true|1)$/i.test(pv)?true:/^(non|no|false|0)$/i.test(pv)?false:null;
      const poste=String(r[12]==null?"":r[12]).trim(); let pieces=null; try{pieces=r[13]?JSON.parse(r[13]):null;}catch(e){}
      rows.push({compte:acc,date,evenement:normEv(r[1]),designation:String(r[2]==null?"":r[2]).trim(),recette:R>0?R:0,depense:R>0?0:D,type:String(r[5]==null?"":r[5]).trim(),commentaire:r[6]==null?"":String(r[6]).trim(),pointe:pt,poste:POSTES_ALL.includes(poste)?poste:"",...(pieces&&pieces.length?{pieces}:{})});
    }
  }
  if(!rows.length)throw new Error("Aucune opération trouvée. Le fichier doit garder les colonnes Date, EVENEMENT, Designation, Recettes, Dépenses, Type de Payement, Commentaires.");
  const sh=n=>wb.Sheets[n]?XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:null}).slice(1).filter(r=>r&&r.some(v=>v!=null&&v!=="")):null;
  const extra={ev:sh("Événements"),ann:sh("Annonceurs"),cpt:sh("Comptages de caisse"),rec:sh("Récurrentes"),reg:sh("Réglages"),pv:sh("Prévisionnel"),art:sh("Articles"),mvt:sh("Mouvements de stock"),tg:sh("Grille buvette"),doc:sh("Documents")};
  return {rows,sheets:names.length,noDate,name:file.name,extra};
}
function restoreOps(x){
  const ops=[];
  if(x.ev){
    S.evenements.forEach(m=>ops.push({t:"delete",col:"evenements",id:m.id})); S.budgets.forEach(b=>ops.push({t:"delete",col:"budgets",id:b.id}));
    for(const r of x.ev){
      const n=eventKey(r[0]).parent; if(!n)continue;
      const st=strip(r[3]), note=String(r[7]==null?"":r[7]);
      if(st)ops.push({t:"set",col:"evenements",id:slug(n),data:{nom:n,debut:parseDate(r[1]),fin:parseDate(r[2]),statut:st==="clos"?"clos":"ouvert",sous:String(r[4]||"").split(/[,;]/).map(normEv).filter(Boolean),note,...(r[8]?(()=>{try{return {resa:JSON.parse(r[8])};}catch(e){return {};}})():{})}});
      if((r[5]!=null&&r[5]!=="")||(r[6]!=null&&r[6]!==""))ops.push({t:"set",col:"budgets",id:slug(n),data:{evenement:n,recettes:round2(parseNum(r[5])),depenses:round2(parseNum(r[6])),note}});
    }
  }
  if(x.ann){
    S.annonceurs.forEach(a=>ops.push({t:"delete",col:"annonceurs",id:a.id}));
    const by=new Map();
    for(const r of x.ann){
      const nom=String(r[0]||"").trim(); if(!nom)continue;
      const k=strip(nom); let a=by.get(k);
      if(!a){a={nom,contact:String(r[1]||""),tel:String(r[2]||""),email:String(r[3]||""),note:String(r[4]||""),encarts:{}};by.set(k,a);}
      if(r[9]){try{const full=JSON.parse(r[9]);if(full&&full.nom){Object.assign(a,full);a._full=1;}}catch(e){}}
      if(a._full)continue;
      const y=parseInt(r[5]); if(y){const st=Object.keys(ASTAT).find(s=>strip(ASTAT[s][0])===strip(r[7]))||"promis";a.encarts[y]={montant:round2(parseNum(r[6])),statut:st,date:parseDate(r[8])||null,ecriture:null};}
    }
    by.forEach(a=>{delete a._full;ops.push({t:"set",col:"annonceurs",id:store.newId("annonceurs"),data:a});});
  }
  if(x.doc){
    S.documents.forEach(d=>ops.push({t:"delete",col:"documents",id:d.id}));
    for(const r of x.doc){let d=null;try{d=JSON.parse(r[6]);}catch(e){}if(!d&&r[1])d={n:String(r[0]||"Document"),u:String(r[1]),t:Object.keys(DOC_TYPES).find(k=>DOC_TYPES[k]===r[2])||"autre",annee:String(r[3]||""),evenement:String(r[4]||""),d:String(r[5]||"")};if(d)ops.push({t:"set",col:"documents",id:store.newId("documents"),data:d});}
  }
  if(x.cpt){
    S.caisses.forEach(c=>ops.push({t:"delete",col:"caisses",id:c.id}));
    const by=new Map();
    x.cpt.forEach((r,i)=>{const n=eventKey(r[0]).parent;if(!n)return;if(!by.has(n))by.set(n,[]);by.get(n).push({id:"s"+i+Date.now().toString(36),libelle:String(r[1]||""),date:parseDate(r[2]),activite:String(r[3]||"Buvette & caisse"),montant:round2(parseNum(r[4])),fond:round2(parseNum(r[5])),cb:round2(parseNum(r[6])),detail:parseDetail(r[7])});});
    by.forEach((s,n)=>ops.push({t:"set",col:"caisses",id:slug(n),data:{evenement:n,sessions:s}}));
  }
  if(x.rec||x.reg||x.tg){
    const p={};
    if(x.rec)p.recurrentes=x.rec.filter(r=>r[0]).map((r,i)=>({id:"r"+i+Date.now().toString(36),designation:String(r[0]),compte:/livret/i.test(String(r[1]))?"LA":"CC",evenement:normEv(r[2])||"AUTRE",sens:/recette/i.test(String(r[3]))?"rec":"dep",montant:round2(parseNum(r[4])),type:String(r[5]||"Prélevement"),poste:POSTES_ALL.includes(String(r[6]||""))?String(r[6]):"",jour:parseInt(r[7])||1,depuis:ymOf(r[8])||today().slice(0,7),derniere:ymOf(r[9])}));
    if(x.reg){const f=x.reg.find(r=>/frais/i.test(String(r[0])));if(f)p.fraisVirement=round2(parseNum(f[1]));const s=x.reg.find(r=>/seuil/i.test(String(r[0])));if(s)p.seuilTreso=round2(parseNum(s[1]));const mc=x.reg.find(r=>/marge/i.test(String(r[0])));if(mc)p.margeCible=parseNum(mc[1]);}
    if(x.tg)p.tarifs=x.tg.filter(r=>r[1]).map(r=>({id:String(r[0]||("t"+Math.random().toString(36).slice(2,8))),nom:String(r[1]),famille:String(r[2]||"Autre"),prix:round2(parseNum(r[3]))}));
    ops.push({t:"merge",col:"parametres",id:"general",data:p});
  }
  if(x.pv){
    S.previsions.forEach(d=>ops.push({t:"delete",col:"previsions",id:d.id}));
    const by=new Map(), nul=v=>v==null||v==="";
    x.pv.forEach((r,i)=>{const n=eventKey(r[0]).parent;if(!n)return;if(!by.has(n))by.set(n,[]);by.get(n).push({id:"l"+i+Date.now().toString(36),sens:/recette/i.test(String(r[1]))?"rec":"dep",poste:String(r[2]||""),libelle:String(r[3]||""),qte:nul(r[4])?null:parseNum(r[4]),pu:nul(r[5])?null:round2(parseNum(r[5])),montant:round2(parseNum(r[6])),statut:/engag/i.test(String(r[7]))?"engage":"prevu",echeance:parseDate(r[8]),note:String(r[9]||"")});});
    by.forEach((l,n)=>ops.push({t:"set",col:"previsions",id:slug(n),data:{evenement:n,lignes:l}}));
  }
  if(x.art){
    S.articles.forEach(a=>ops.push({t:"delete",col:"articles",id:a.id})); S.mouvements.forEach(m=>ops.push({t:"delete",col:"mouvements",id:m.id}));
    const ids=new Map();
    for(const r of x.art){const nom=String(r[0]||"").trim();if(!nom)continue;const id=store.newId("articles");ids.set(strip(nom),id);ops.push({t:"set",col:"articles",id,data:{nom,categorie:CATS.includes(String(r[1]))?String(r[1]):"Autre",unite:String(r[2]||""),seuil:round2(parseNum(r[3])),prixAchat:round2(parseNum(r[4])),prixVente:round2(parseNum(r[5])),lieu:String(r[6]||""),note:String(r[7]||""),actif:!/^non$/i.test(String(r[8]||"")),tarif:(()=>{const n=strip(r[10]);if(!n)return "";const src=x.tg?x.tg.map(q=>({id:String(q[0]),nom:String(q[1])})):tarifs();const f=src.find(q=>strip(q.nom)===n);return f?f.id:"";})(),rendement:parseNum(r[11]),fournisseur:String(r[12]||"").trim(),colisage:parseNum(r[13])}});}
    if(x.mvt)x.mvt.forEach((r,i)=>{const id=ids.get(strip(r[2]));if(!id)return;const ty=Object.keys(MVT).find(k=>strip(MVT[k][0])===strip(r[1]))||"entree";ops.push({t:"set",col:"mouvements",id:store.newId("mouvements"),data:{date:parseDate(r[0]),type:ty,article:id,articleNom:String(r[2]),qte:round2(parseNum(r[3])),pu:Math.round(parseNum(r[4])*10000)/10000,evenement:normEv(r[5]),note:String(r[6]||""),ecart:null,ordre:i,par:String(r[7]||""),fournisseur:String(r[8]||""),facture:String(r[9]||"")}});});
  }
  return ops;
}
async function startImport(file){
  if(!canWrite())return;
  try{
    pendingImport=await readFile(file);
    const p=pendingImport, x=p.extra, parts=[];
    $("iInfo").textContent=`${p.name} : ${p.rows.length} opérations lues sur ${p.sheets} feuille(s)`+(p.noDate?`, dont ${p.noDate} sans date lisible.`:".");
    if(x.ev)parts.push(`${x.ev.length} événement(s)`); if(x.ann)parts.push(`${new Set(x.ann.map(r=>strip(r[0]))).size} annonceur(s)`); if(x.cpt)parts.push(`${x.cpt.length} comptage(s) de caisse`); if(x.rec)parts.push(`${x.rec.length} opération(s) récurrente(s)`); if(x.pv)parts.push(`${x.pv.length} ligne(s) de prévisionnel`); if(x.art)parts.push(`${x.art.length} article(s) de stock`); if(x.mvt)parts.push(`${x.mvt.length} mouvement(s) de stock`);
    $("iExtraL").hidden=!parts.length&&!x.reg; $("iExtra").checked=true;
    $("iExtraT").textContent=`Restaurer aussi les autres données de la sauvegarde : ${parts.join(", ")||"réglages"} (remplace les listes actuelles)`;
    $("iModeF").hidden=!S.ecr.length; document.querySelector("input[name=iMode][value=add]").checked=true;
    $("dlgI").showModal();
  }catch(e){flash(e.message||"Fichier illisible.",true);}
}
$("fI").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const p=pendingImport; if(!p)return;
  const replace=S.ecr.length>0&&document.querySelector("input[name=iMode]:checked").value==="replace", pt=$("iPt").checked;
  const ops=[]; if(replace)S.ecr.forEach(e=>ops.push({t:"delete",col:"ecritures",id:e.id}));
  p.rows.forEach((r,i)=>ops.push(opNewEcr(Object.assign({},r,{pointe:r.pointe==null?pt:r.pointe}),i)));
  const extra=!$("iExtraL").hidden&&$("iExtra").checked;
  if(extra)ops.push(...restoreOps(p.extra));
  $("iGo").disabled=true;
  const ok=await run(store.commit(ops,{action:"Import",texte:`${p.name} : ${p.rows.length} opérations ${replace?"(remplacement complet)":"ajoutées"}${extra?", autres données restaurées":""}`}),`${p.rows.length} opérations importées${extra?" et autres données restaurées":""}.`);
  $("iGo").disabled=false; if(ok){$("dlgI").close();pendingImport=null;}
});
$("file").addEventListener("change",e=>{const f=e.target.files[0];if(f)startImport(f);e.target.value="";});
function download(blob,name){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}
function exportXlsx(){
  // sauvegarde au format du Google Sheet d'origine : deux feuilles, mêmes colonnes, totaux en I2:L2 ;
  // colonnes H (pointé) et M (poste choisi) en plus, puis les autres données sur des feuilles séparées
  if(typeof XLSX==="undefined"){flash("La bibliothèque Excel n'a pas pu se charger.",true);return;}
  const wb=XLSX.utils.book_new(), all=round2(sumOf(M.lines,l=>l.rec-l.dep));
  for(const [acc,title,first,other] of [["CC","Compte Courant",4,"Livret A"],["LA","Livret A",3,"Compte Courant"]]){
    const ls=M.lines.filter(l=>l.acc===acc);
    const aoa=[["Date","EVENEMENT","Designation","Recettes (€)","Dépenses (€)","Type de Payement","Commentaires","Pointé","TOTAL Recette :","TOTAL Dépense :","SOLDE du compte :","TOTAL DES COMPTES","Poste (application)","Pièces jointes (application)"],[null]];
    if(acc==="CC")aoa.push(["DATE","EVENEMENT","Designation","Recette","Depense","Type de Payement","Commentaire"]);
    for(const l of ls)aoa.push([null,l.evt,l.des,l.rec||null,l.dep||null,l.type,l.com,l.pointe?"oui":"non",null,null,null,null,l.poste||null,l.pieces?JSON.stringify(l.pieces):null]);
    const ws=XLSX.utils.aoa_to_sheet(aoa);
    ls.forEach((l,i)=>{if(l.iso)ws["A"+(first+i)]={t:"n",v:Date.parse(l.iso+"T00:00:00Z")/864e5+25569,z:"dd/mm/yyyy"};});
    const last=Math.max(2012,first+ls.length+500), r=round2(sumOf(ls,l=>l.rec)), d=round2(sumOf(ls,l=>l.dep));
    ws.I2={t:"n",v:r,f:`SUM(D${first}:D${last})`}; ws.J2={t:"n",v:d,f:`SUM(E${first}:E${last})`};
    ws.K2={t:"n",v:round2(r-d),f:"I2-J2"}; ws.L2={t:"n",v:all,f:`K2+'${other}'!K2`};
    ws["!cols"]=[{wch:12},{wch:24},{wch:48},{wch:13},{wch:13},{wch:16},{wch:40},{wch:8},{wch:16},{wch:16},{wch:18},{wch:20},{wch:24},{wch:30}];
    XLSX.utils.book_append_sheet(wb,ws,title);
  }
  const add=(name,aoa)=>{if(aoa.length>1)XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(aoa),name);};
  const evR=[["Événement","Début","Fin","Statut","Sous-rubriques","Recettes prévues","Dépenses prévues","Note","Réservations (application)"]];
  for(const n of new Set([...S.evenements.map(m=>eventKey(m.nom).parent),...S.budgets.map(b=>eventKey(b.evenement).parent)])){
    const m=S.evenements.find(x=>eventKey(x.nom).parent===n), b=S.budgets.find(x=>eventKey(x.evenement).parent===n);
    evR.push([n,(m&&m.debut)||"",(m&&m.fin)||"",m?(m.statut==="clos"?"clos":"en cours"):"",m&&m.sous?m.sous.join(", "):"",b?b.recettes:"",b?b.depenses:"",(m&&m.note)||(b&&b.note)||"",m&&m.resa?JSON.stringify(m.resa):""]);
  }
  add("Événements",evR);
  const anR=[["Annonceur","Contact","Téléphone","E-mail","Note","Année","Montant","Statut","Payé le","Fiche complète (application)"]];
  for(const a of S.annonceurs){const ys=Object.keys(a.encarts||{}).sort(),js=JSON.stringify(annData(a));if(!ys.length)anR.push([a.nom,a.contact||"",a.tel||"",a.email||"",a.note||"","","","","",js]);ys.forEach((y,i)=>{const c=a.encarts[y];anR.push([a.nom,a.contact||"",a.tel||"",a.email||"",a.note||"",+y,+c.montant||0,ast(c.statut)[0],c.date||"",i?"":js]);});}
  add("Annonceurs",anR);
  add("Documents",[["Nom","Lien","Type","Année","Événement","Ajouté le","Fiche (application)"],...S.documents.map(d=>[d.n||"",d.u||"",DOC_TYPES[d.t]||"",d.annee||"",d.evenement||"",d.d||"",JSON.stringify((({id,...r})=>r)(d))])]);
  const cR=[["Événement","Comptage","Date","Activité","Espèces","Dont fond","Carte","Détail"]];
  for(const c of S.caisses)for(const s of c.sessions||[])cR.push([c.evenement,s.libelle||"",s.date||"",s.activite||"",+s.montant||0,+s.fond||0,+s.cb||0,detailTxt(s.detail)]);
  add("Comptages de caisse",cR);
  const rR=[["Désignation","Compte","Événement","Sens","Montant","Paiement","Poste","Jour","Depuis","Dernière créée"]];
  for(const r of P().recurrentes||[])rR.push([r.designation,r.compte==="LA"?"Livret A":"Compte courant",r.evenement,r.sens==="rec"?"Recette":"Dépense",+r.montant||0,r.type,r.poste||"",+r.jour||1,r.depuis||"",r.derniere||""]);
  add("Récurrentes",rR);
  const pvR=[["Événement","Sens","Poste","Libellé","Quantité","Prix unitaire","Montant","Statut","Échéance","Note"]];
  for(const d of S.previsions)for(const l of d.lignes||[])pvR.push([d.evenement,l.sens==="rec"?"Recette":"Dépense",l.poste,l.libelle||"",l.qte==null?"":+l.qte,l.pu==null?"":+l.pu,+l.montant||0,l.statut==="engage"?"Engagé":"Prévu",l.echeance||"",l.note||""]);
  add("Prévisionnel",pvR);
  const stS=stockState(), arR=[["Article","Catégorie","Unité","Seuil","Prix d'achat","Prix de vente","Lieu","Note","Actif","Stock actuel","Vendu comme","Unités vendues par article","Fournisseur habituel","Acheté par multiple de"]];
  for(const a of S.articles.slice().sort(artSort))arR.push([a.nom,a.categorie||"",a.unite||"",+a.seuil||0,+a.prixAchat||0,+a.prixVente||0,a.lieu||"",a.note||"",a.actif===false?"non":"oui",(stS.get(a.id)||{qty:0}).qty,(tarifOf(a.tarif)||{nom:""}).nom,+a.rendement||0,a.fournisseur||"",+a.colisage||0]);
  add("Articles",arR);
  const mvR=[["Date","Opération","Article","Quantité","Prix unitaire","Événement","Note","Saisi par","Fournisseur","Facture"]];
  for(const m of S.mouvements.slice().sort(byOrder))mvR.push([m.date||"",(MVT[m.type]||["?"])[0],(S.articles.find(a=>a.id===m.article)||{nom:m.articleNom}).nom,+m.qte||0,+m.pu||0,m.evenement||"",m.note||"",m.par||"",m.fournisseur||"",m.facture||""]);
  add("Mouvements de stock",mvR);
  add("Grille buvette",[["Id","Produit vendu","Famille","Prix"],...tarifs().map(x=>[x.id,x.nom,x.famille,+x.prix])]);
  add("Journal des modifications",[["Quand","Qui","Type","Détail"],...S.journal.map(j=>[tsText(j.at),j.nom||"",j.action||"",j.texte||""])]);
  if(isAdmin()&&S.connexions.length)add("Journal des connexions",[["Quand","Qui","E-mail","Événement","Statut","Appareil"],...S.connexions.map(c=>[tsText(c.at),c.nom||"",c.email||"",c.ev||"",c.statut||"",c.ua||""])]);
  add("Réglages",[["Paramètre","Valeur"],["Frais par virement",+P().fraisVirement],["Seuil d'alerte de trésorerie",+P().seuilTreso],["Marge visée buvette (%)",+P().margeCible]]);
  download(new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),`Cahier_des_comptes_${today()}.xlsx`);
  try{localStorage.setItem("cahier-derniere-sauvegarde",today());}catch(e){}
  renderLines();
}
function exportCsv(lines,fname){
  const ls=lines||M.lines, q=v=>`"${String(v==null?"":v).replace(/"/g,'""')}"`, n=v=>v?v.toFixed(2).replace(".",","):"";
  const rows=[["Compte","Date","EVENEMENT","Designation","Recettes (€)","Dépenses (€)","Type de Payement","Commentaires","Pointé","Poste"].map(q).join(";"),...ls.map(l=>[l.acc==="LA"?"Livret A":"Compte courant",fdate(l.iso),l.evt,l.des,n(l.rec),n(l.dep),l.type,l.com,l.pointe?"oui":"",l.cat].map(q).join(";"))];
  download(new Blob(["﻿"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"}),fname||`cahier-des-comptes-${today()}.csv`);
}
$("xXlsx").onclick=exportXlsx; $("xCsv").onclick=()=>exportCsv();

/* ================= événements d'interface ================= */
document.addEventListener("click",async e=>{
  let t;
  if((t=e.target.closest("[data-close]"))){t.closest("dialog").close();return;}
  if(e.target.id==="selAll"){const on=e.target.checked;shownIds.forEach(id=>{if(on)SEL.add(id);else SEL.delete(id);});syncSel();return;}
  if((t=e.target.closest("[data-sel]"))){pick(t,e.shiftKey);return;}
  if((t=e.target.closest("[data-nopj]"))&&canWrite()){const l=M.lines.find(x=>x.id===t.dataset.nopj);if(!l)return;
    t.disabled=true;
    await run(store.commit([{t:"update",col:"ecritures",id:l.id,data:{sansJustif:true}}],{action:"Justificatif",texte:`Pas de justificatif · ${resume({date:l.iso,compte:l.acc,evenement:l.evt,designation:l.des,recette:l.rec,depense:l.dep})}`}),"Noté : pas de justificatif pour cette dépense.");
    return;}
  if((t=e.target.closest("[data-edit]"))){openEcriture(t.dataset.edit);return;}
  if((t=e.target.closest("[data-s]"))){season=t.dataset.s;renderSynthese();return;}
  if((t=e.target.closest("[data-ev]"))){openFiche(t.dataset.ev);return;}
  if((t=e.target.closest("[data-signout]"))){store.signOut();return;}
  if((t=e.target.closest("[data-f]"))){curFam=t.dataset.f;renderEditions();return;}
  if((t=e.target.closest("[data-evf]"))){evFilter=t.dataset.evf;renderEvenements();return;}
  if((t=e.target.closest("[data-evedit]"))){openEventDialog(t.dataset.evedit);return;}
  if((t=e.target.closest("[data-af]"))){aFilter=t.dataset.af;renderEncarts();return;}
  if((t=e.target.closest("[data-apay]"))){openPay(t.dataset.apay);return;}
  if((t=e.target.closest("[data-aedit]"))){openAnn(t.dataset.aedit);return;}
  if((t=e.target.closest("[data-qedit]"))){openComptage(t.dataset.qedit);return;}
  if((t=e.target.closest("[data-uedit]"))){openRec(t.dataset.uedit);return;}
  if((t=e.target.closest("[data-gen]"))){openGen();return;}
  if((t=e.target.closest("[data-no]"))){const d=S.demandes.find(x=>x.id===t.dataset.no);if(d)await run(store.commit([{t:"delete",col:"demandes",id:d.id}],{action:"Accès",texte:`${d.nom||d.email} : demande refusée`}),"Demande refusée.");return;}
  if((t=e.target.closest("[data-rm]"))){const m=S.membres.find(x=>x.id===t.dataset.rm);if(m&&await ask(`Retirer l'accès de ${m.nom||m.email} ?`,"Retirer"))await run(store.commit([{t:"delete",col:"membres",id:m.id}],{action:"Accès",texte:`${m.nom||m.email} : accès retiré`}),"Accès retiré.");return;}
});
document.addEventListener("change",async e=>{
  const t=e.target;
  if(t.classList&&t.classList.contains("evsel")){
    if(t.value==="__new"){t.value=t.dataset.prev||"";openEventDialog(null,name=>{setEv(t,name,today());t.dispatchEvent(new Event("change",{bubbles:true}));t.dispatchEvent(new Event("input",{bubbles:true}));});}
    else t.dataset.prev=t.value;
    return;
  }
  if(t.dataset.pt){
    const l=M.lines.find(x=>x.id===t.dataset.pt);
    if(l&&!await run(store.commit([{t:"update",col:"ecritures",id:l.id,data:{pointe:t.checked}}],{action:t.checked?"Vérification":"Dévérification",texte:resume({date:l.iso,compte:l.acc,evenement:l.evt,designation:l.des,recette:l.rec,depense:l.dep})})))t.checked=!t.checked;
    return;
  }
  if(t.dataset.astat){
    const a=S.annonceurs.find(x=>x.id===t.dataset.astat); if(!a)return;
    const v=t.value, y=aYear, enc=Object.assign({},a.encarts||{});
    if(v==="paye"){t.value=enc[y]?enc[y].statut:"";openPay(a.id);return;}
    if(!v)delete enc[y]; else enc[y]=Object.assign({montant:+((enc[y-1]||{}).montant)||0},enc[y]||{},{statut:v});
    await run(store.commit([{t:"update",col:"annonceurs",id:a.id,data:{encarts:enc}}],{action:"Encarts",texte:`${a.nom} : encart ${y} ${v?ast(v)[0].toLowerCase():"retiré"}`}),"Statut modifié.");
  }
});
$("evSel").addEventListener("change",e=>{curEv=e.target.value;renderEvent();});
$("q").addEventListener("input",renderLines);
for(const id of ["fEv","fCat","fAcc","fPt","fDu","fAu"])$(id).addEventListener("change",renderLines);
$("fClear").onclick=()=>{$("q").value="";for(const id of ["fEv","fCat","fAcc","fPt","fDu","fAu"])$(id).value="";renderLines();};
$("copyEv").addEventListener("click",async()=>{
  const evs=M.events.filter(inSeason), n=v=>v.toFixed(2).replace(".",",");
  const txt=["Événement\tRecettes\tDépenses\tRésultat\tHors subvention",...evs.map(e=>[e.name,n(e.rec),n(e.dep),n(e.res),n(e.resHS)].join("\t"))].join("\n");
  try{await navigator.clipboard.writeText(txt);flash("Tableau copié : collez-le dans un tableur ou un courriel.");}catch(err){flash("La copie a été refusée par le navigateur.",true);}
});
const app=$("app");
app.addEventListener("dragover",e=>{if(canWrite()){e.preventDefault();app.classList.add("drop");}});
app.addEventListener("dragleave",()=>app.classList.remove("drop"));
app.addEventListener("drop",e=>{if(!canWrite())return;e.preventDefault();app.classList.remove("drop");const f=e.dataTransfer.files[0];if(f)startImport(f);});
window.addEventListener("hashchange",()=>{if(S.user&&S.role){show();window.scrollTo(0,0);}});

/* ================= prévisionnel ================= */
const pvDoc=n=>S.previsions.find(p=>p.id===slug(n));
const pvLines=n=>{const d=pvDoc(n);return (d&&d.lignes)||[];};
const yearOf=n=>{const m=/(\d{4})/.exec(n||"");return m?+m[1]:null;};
const famOf=n=>String(n||"").replace(/\s*\d{4}\s*/," ").replace(/\s+/g," ").trim();
let pvEv=null, lEditing=null;
function pvNames(){
  const names=new Set(), L=evList();
  L.forEach(x=>{if(isOpen(x)||(x.ev&&x.ev.upcoming))names.add(x.name);});
  S.previsions.forEach(p=>names.add(eventKey(p.evenement).parent));
  const key=n=>{const x=L.find(y=>y.name===n);return (x&&x.managed&&(x.managed.debut||x.managed.fin))||(x&&x.ev&&x.ev.first)||String(yearOf(n)||9999);};
  return [...names].filter(Boolean).sort((a,b)=>key(a).localeCompare(key(b)));
}
function renderPrev(){
  const names=pvNames(); if(FICHE&&!names.includes(FICHE))names.unshift(FICHE);
  if(!pvEv||!names.includes(pvEv)) pvEv=names.find(n=>pvLines(n).length)||names[0]||null;
  $("pvSel").innerHTML=names.length?names.map(n=>`<option ${n===pvEv?"selected":""}>${esc(n)}</option>`).join(""):`<option value="">Aucun événement en cours</option>`;
  $("pvPrev").disabled=$("pvAddRec").disabled=$("pvAddDep").disabled=!pvEv;
  renderProjection();
  if(!pvEv){$("pvTiles").innerHTML="";$("pvTable").innerHTML=`<tbody><tr><td class="muted">Créez d'abord un événement « en cours » dans l'onglet Événements.</td></tr></tbody>`;return;}
  const L=pvLines(pvEv), e=M.events.find(x=>x.name===pvEv), w=canWrite();
  const pRec=sumOf(L.filter(l=>l.sens==="rec"),l=>+l.montant||0), pDep=sumOf(L.filter(l=>l.sens==="dep"),l=>+l.montant||0);
  const rRec=e?e.rec:0, rDep=e?e.dep:0, res=pRec-pDep;
  const engP={}; L.filter(l=>l.sens==="dep"&&l.statut==="engage").forEach(l=>{engP[l.poste]=(engP[l.poste]||0)+(+l.montant||0);});
  const engRest=sumOf(Object.entries(engP),([k,v])=>Math.max(0,v-((e&&e.depCat[k])||0)));
  $("pvTiles").innerHTML=`
    <div class="tile"><h3>Recettes prévues</h3><div class="v">${fm(pRec)}</div><div class="s">réalisées à date ${fm(rRec)}</div></div>
    <div class="tile"><h3>Dépenses prévues</h3><div class="v">${fm(pDep)}</div><div class="s">réalisées à date ${fm(rDep)}</div></div>
    <div class="tile ${tone(res)}"><h3>Résultat prévu</h3><div class="v ${cls(res)}">${sg(res)}</div><div class="s">réalisé à date ${sg(rRec-rDep)}</div></div>
    <div class="tile ${engRest>0.005?"acc":""}"><h3>Engagé, reste à payer</h3><div class="v">${fm(engRest)}</div><div class="s">devis signés et commandes</div></div>`;
  // 1. le budget : uniquement les lignes prévues
  const nc=w?8:7;
  const block=(sens,title)=>{
    const lines=L.filter(l=>l.sens===sens), tot=sumOf(lines,l=>+l.montant||0);
    const pvOf=p=>sumOf(lines.filter(l=>l.poste===p),l=>+l.montant||0);
    const postes=[...new Set(lines.map(l=>l.poste))].sort((a,b)=>pvOf(b)-pvOf(a));
    let h=`<tr class="grp"><td colspan="${nc}">${title}</td></tr>`;
    for(const p of postes){
      const ls=lines.filter(l=>l.poste===p);
      for(const l of ls){
        const need=sens==="rec"&&+l.qte>0&&+l.pu>0?(res>=0?"atteint":qfmt(Math.ceil(+l.qte+(-res)/(+l.pu)))):"";
        const st=sens==="dep"?(l.statut==="engage"?`<span class="pill warn">Engagé</span>`:`<span class="pill neutral">Prévu</span>`)+(l.echeance?` <span class="small muted">${fdate(l.echeance)}</span>`:""):"";
        h+=`<tr><td class="small muted">${esc(p)}</td><td>${esc(l.libelle||"")}${l.note?`<div class="small muted">${esc(l.note)}</div>`:""}</td><td class="r num">${l.qte?qfmt(l.qte):""}</td><td class="r num">${+l.pu?fm(+l.pu):""}</td><td class="r num">${fm(+l.montant||0)}</td><td>${st}</td><td class="r num small">${need}</td>${w?`<td><button type="button" class="mini" data-pvl="${esc(l.id)}">Modifier</button></td>`:""}</tr>`;
      }
      if(ls.length>1)h+=`<tr class="sub"><td colspan="4" class="small">Sous-total ${esc(p)}</td><td class="r num small">${fm(pvOf(p))}</td><td colspan="${nc-5}"></td></tr>`;
    }
    h+=lines.length?`<tr class="total"><td colspan="4">Total ${title.toLowerCase()} prévues</td><td class="r num">${fm(tot)}</td><td colspan="${nc-5}"></td></tr>`:`<tr><td colspan="${nc}" class="muted">Aucune ${sens==="rec"?"recette":"dépense"} prévue. ${w?`Ajoutez-en avec « + ${sens==="rec"?"Recette":"Dépense"} prévue ».`:""}</td></tr>`;
    return h;
  };
  $("pvTable").innerHTML=`<thead><tr><th>Catégorie</th><th>Libellé</th><th class="r">Qté</th><th class="r">Prix unit.</th><th class="r">Montant</th><th>Statut</th><th class="r">Pour l'équilibre</th>${w?"<th></th>":""}</tr></thead><tbody>${block("rec","Recettes")}${block("dep","Dépenses")}<tr class="total big"><td colspan="4">Résultat prévu</td><td class="r num ${cls(res)}">${sg(res)}</td><td colspan="${nc-5}"></td></tr></tbody>`;
  // 2. le suivi : prévu face au réalisé, à part
  const box=$("pvSuivi"), hasReal=!!e&&(rRec>0.005||rDep>0.005);
  box.hidden=!hasReal&&!L.length;
  if(box.hidden)return;
  const cmp=(sens,title)=>{
    const lines=L.filter(l=>l.sens===sens), real=e?(sens==="rec"?e.recCat:e.depCat):{};
    const pvOf=p=>sumOf(lines.filter(l=>l.poste===p),l=>+l.montant||0);
    const inB=[...new Set(lines.map(l=>l.poste))].sort((a,b)=>pvOf(b)-pvOf(a));
    const out=Object.keys(real).filter(k=>k!=="Fond de caisse"&&Math.abs(real[k])>0.005&&!inB.includes(k)).sort((a,b)=>real[b]-real[a]);
    const row=(p,pv,rv,hb)=>{const ec=sens==="rec"?rv-pv:pv-rv, used=pv>0.005?Math.min(100,rv/pv*100):0;
      return `<tr><td>${esc(p)}${hb?` <span class="pill warn">hors budget</span>`:""}</td><td class="r num">${hb?"·":fm(pv)}</td><td class="r num">${fm(rv)}</td><td class="sv">${hb||pv<=0.005?"":`<div class="svb"><div style="width:${used}%" class="${sens==="dep"&&rv>pv+0.005?"over":""}"></div></div>`}</td><td class="r num ${cls(ec)}">${Math.abs(ec)<0.005?"·":sg(ec)}</td></tr>`;};
    let h=`<tr class="grp"><td colspan="5">${title}</td></tr>`;
    for(const p of inB)h+=row(p,pvOf(p),real[p]||0,false);
    for(const p of out)h+=row(p,0,real[p],true);
    if(!inB.length&&!out.length)h+=`<tr><td colspan="5" class="muted">Rien pour l'instant.</td></tr>`;
    return h;
  };
  const nb=e?Object.entries(e.depCat).filter(([k,v])=>k!=="Fond de caisse"&&v>0.005&&!L.some(l=>l.sens==="dep"&&l.poste===k)):[];
  $("pvSuiviSum").innerHTML=`Suivi : prévu face au réalisé${hasReal?` <span class="small muted">· réalisé à date ${sg(rRec-rDep)}${nb.length?` · ${fm(sumOf(nb,([,v])=>v))} de dépenses hors budget`:""}</span>`:""}`;
  $("pvCmp").innerHTML=`<thead><tr><th>Catégorie</th><th class="r">Prévu</th><th class="r">Réalisé</th><th>Consommé</th><th class="r">Écart</th></tr></thead><tbody>${cmp("rec","Recettes")}${cmp("dep","Dépenses")}<tr class="total"><td>Résultat</td><td class="r num ${cls(res)}">${sg(res)}</td><td class="r num ${cls(rRec-rDep)}">${sg(rRec-rDep)}</td><td></td><td></td></tr></tbody>`;
}
function projection(){
  const seuil=+P().seuilTreso||0, t=today(), start=t.slice(0,7), months=[...Array(12)].map((_,i)=>addMonth(start,i));
  const flows=new Map(months.map(m=>[m,[]]));
  const add=(ym,label,amt)=>{if(Math.abs(amt)<0.005)return;const k=ym<start?start:ym;if(flows.has(k))flows.get(k).push({label,amt:round2(amt)});};
  for(const r of P().recurrentes||[])for(const ym of months){if(r.depuis&&ym<r.depuis)continue;if(r.derniere&&ym<=r.derniere)continue;add(ym,r.designation,(r.sens==="rec"?1:-1)*(+r.montant||0));}
  const noDate=[], L=evList();
  for(const d of S.previsions){
    const name=eventKey(d.evenement).parent, ls=d.lignes||[], e=M.events.find(x=>x.name===name), m=L.find(x=>x.name===name);
    if(m&&m.managed&&m.managed.statut==="clos")continue;
    const remRec=Math.max(0,sumOf(ls.filter(l=>l.sens==="rec"),l=>+l.montant||0)-(e?e.rec:0));
    let remDep=Math.max(0,sumOf(ls.filter(l=>l.sens==="dep"),l=>+l.montant||0)-(e?e.dep:0));
    for(const l of ls.filter(l=>l.sens==="dep"&&l.statut==="engage"&&l.echeance&&l.echeance>=t).sort((a,b)=>a.echeance.localeCompare(b.echeance))){
      const a=Math.min(remDep,+l.montant||0); if(a>0){add(l.echeance.slice(0,7),`${name} : ${l.libelle||l.poste}`,-a);remDep-=a;}
    }
    const when=m&&m.managed&&(m.managed.fin||m.managed.debut);
    if(!when){if(remRec>0.005||remDep>0.005)noDate.push(name);continue;}
    add(when.slice(0,7),`${name} : recettes restantes`,remRec); add(when.slice(0,7),`${name} : dépenses restantes`,-remDep);
  }
  const start0=round2(sumOf(M.lines,l=>l.rec-l.dep)); let solde=start0;
  const rows=months.map(ym=>{const f=flows.get(ym), inn=sumOf(f.filter(x=>x.amt>0),x=>x.amt), out=sumOf(f.filter(x=>x.amt<0),x=>-x.amt);solde=round2(solde+inn-out);return {ym,f,inn,out,solde};});
  const min=rows.reduce((a,r)=>r.solde<a.solde?r:a,rows[0]);
  return {start:start0,rows,min,seuil,noDate};
}
function niceStep(span){const raw=Math.max(span,1)/4, p=Math.pow(10,Math.floor(Math.log10(raw)));return [1,2,2.5,5,10].map(k=>k*p).find(s=>s>=raw)||10*p;}
function renderProjection(){
  const p=projection(), r=p.rows, below=r.find(x=>x.solde<p.seuil);
  $("prjPill").innerHTML=below?`<span class="pill bad">Sous le seuil de ${fm0(p.seuil)} en ${monthLabel(below.ym)} : ${fm0(below.solde)}</span>`:`<span class="pill good">Au plus bas : ${fm0(p.min.solde)} en ${monthLabel(p.min.ym)}</span>`;
  const W=900,H=230,L=70,R=20,T=16,B=30, vals=[p.start,...r.map(x=>x.solde),p.seuil];
  let lo=Math.min(0,...vals), hi=Math.max(...vals); const step=niceStep(hi-lo); lo=Math.floor(lo/step)*step; hi=Math.ceil(hi/step)*step; if(hi<=lo)hi=lo+step;
  const n=r.length, x=i=>L+i*(W-L-R)/n, y=v=>T+(hi-v)/(hi-lo)*(H-T-B);
  let g="";
  for(let v=lo;v<=hi+0.01;v+=step)g+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end">${fm0(v)}</text>`;
  g+=`<text x="${x(0)}" y="${H-10}" text-anchor="middle">auj.</text>`+r.map((m,i)=>`<text x="${x(i+1)}" y="${H-10}" text-anchor="middle">${esc((MOIS[+m.ym.slice(5)-1]||"").replace(".",""))}</text>`).join("");
  if(p.seuil>0)g+=`<line x1="${L}" x2="${W-R}" y1="${y(p.seuil)}" y2="${y(p.seuil)}" stroke="var(--bad)" stroke-dasharray="5 4"/><text x="${W-R}" y="${y(p.seuil)-5}" text-anchor="end" style="fill:var(--bad)">seuil ${fm0(p.seuil)}</text>`;
  const pts=[[x(0),y(p.start)],...r.map((m,i)=>[x(i+1),y(m.solde)])];
  const path=pts.map((q,i)=>(i?"L":"M")+q[0].toFixed(1)+" "+q[1].toFixed(1)).join("");
  const mi=r.indexOf(p.min);
  $("prjChart").innerHTML=`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Trésorerie prévue fin de mois">${g}<path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round"/>${pts.map((q,i)=>`<circle cx="${q[0]}" cy="${q[1]}" r="${i===mi+1?4.5:2.6}" fill="${i&&r[i-1].solde<p.seuil?"var(--bad)":"var(--accent)"}"/>`).join("")}<text x="${pts[mi+1][0]}" y="${pts[mi+1][1]+18}" text-anchor="middle" style="fill:var(--ink);font-weight:600">${fm0(p.min.solde)}</text></svg>`;
  $("prjTable").innerHTML=`<thead><tr><th>Mois</th><th class="r">Entrées prévues</th><th class="r">Sorties prévues</th><th class="r">Trésorerie fin de mois</th><th>Détail</th></tr></thead><tbody><tr><td>Aujourd'hui</td><td></td><td></td><td class="r num"><b>${fm(p.start)}</b></td><td class="small muted">compte courant + Livret A</td></tr>${r.map(m=>`<tr><td>${monthLabel(m.ym)}</td><td class="r num pos">${m.inn?fm(m.inn):""}</td><td class="r num neg">${m.out?fm(m.out):""}</td><td class="r num ${m.solde<p.seuil?"neg":""}"><b>${fm(m.solde)}</b></td><td class="small muted">${esc(m.f.map(f=>`${f.label} ${sg(f.amt)}`).join(" · "))}</td></tr>`).join("")}${p.noDate.length?`<tr><td colspan="5" class="small"><span class="pill warn">Non projeté</span> ${esc(p.noDate.join(", "))} : renseignez les dates dans l'onglet Événements.</td></tr>`:""}</tbody>`;
}

/* ---------- lignes du prévisionnel ---------- */
function lPostes(){const s=$("lRec").checked?"rec":"dep", cur=$("lPoste").value;$("lPoste").innerHTML=(s==="rec"?POSTES_REC:POSTES_DEP).map(v=>`<option ${v===cur?"selected":""}>${esc(v)}</option>`).join("");$("lEngF").hidden=s==="rec";}
function openLine(id,sens){
  if(!pvEv)return;
  lEditing=id?pvLines(pvEv).find(l=>l.id===id):null;
  const l=lEditing||{sens:sens||"dep",poste:sens==="rec"?"Réservations (repas, emplacements)":"Animation & spectacle",libelle:"",qte:null,pu:null,montant:null,statut:"prevu",echeance:"",note:""};
  $("lTitle").textContent=`${lEditing?"Modifier":"Ajouter"} une ligne · ${pvEv}`;
  $("lRec").checked=l.sens==="rec"; $("lDep").checked=l.sens!=="rec";
  $("lPoste").innerHTML=""; lPostes(); $("lPoste").value=l.poste;
  $("lLib").value=l.libelle||""; $("lQte").value=l.qte?String(l.qte).replace(".",","):""; $("lPu").value=dec(l.pu); $("lMont").value=dec(l.montant);
  $("lStat").value=l.statut||"prevu"; $("lEch").value=l.echeance||""; $("lNote").value=l.note||"";
  $("lDel").hidden=!lEditing; $("lErr").hidden=true; $("dlgL").showModal(); $("lLib").focus();
}
async function savePv(lines,texte,msg){
  const n=pvEv, ops=[], b=S.budgets.find(x=>eventKey(x.evenement).parent===n);
  if(lines.length){
    ops.push({t:"set",col:"previsions",id:slug(n),data:{evenement:n,lignes:lines}});
    ops.push({t:"set",col:"budgets",id:b?b.id:slug(n),data:{evenement:n,recettes:round2(sumOf(lines.filter(l=>l.sens==="rec"),l=>+l.montant||0)),depenses:round2(sumOf(lines.filter(l=>l.sens==="dep"),l=>+l.montant||0)),note:(b&&b.note)||""}});
  } else { ops.push({t:"delete",col:"previsions",id:slug(n)}); if(b)ops.push({t:"delete",col:"budgets",id:b.id}); }
  return run(store.commit(ops,{action:"Prévisionnel",texte:`${n} : ${texte}`}),msg);
}
$("pvSel").addEventListener("change",e=>{pvEv=e.target.value;renderPrev();});
$("pvAddRec").onclick=()=>openLine(null,"rec"); $("pvAddDep").onclick=()=>openLine(null,"dep");
$("fL").addEventListener("input",e=>{
  if(e.target.name==="lSens")lPostes();
  if(e.target.id==="lQte"||e.target.id==="lPu"){const q=parseNum($("lQte").value),u=parseNum($("lPu").value);if(q>0&&u>0)$("lMont").value=String(round2(q*u)).replace(".",",");}
});
$("fL").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const sens=$("lRec").checked?"rec":"dep", mont=round2(parseNum($("lMont").value));
  if(!(mont>0)){$("lErr").textContent="Le montant doit être positif (ou saisissez quantité et prix unitaire).";$("lErr").hidden=false;return;}
  const q=$("lQte").value.trim(), u=$("lPu").value.trim();
  const line={id:lEditing?lEditing.id:"l"+Date.now().toString(36),sens,poste:$("lPoste").value,libelle:$("lLib").value.trim(),qte:q?parseNum(q):null,pu:u?round2(parseNum(u)):null,montant:mont,statut:sens==="dep"?$("lStat").value:"prevu",echeance:sens==="dep"&&$("lEch").value?$("lEch").value:null,note:$("lNote").value.trim()};
  const lines=pvLines(pvEv).filter(x=>x.id!==line.id).concat([line]);
  if(await savePv(lines,`ligne « ${line.libelle||line.poste} » ${sens==="rec"?"recette":"dépense"} ${fm(mont)}${line.statut==="engage"?" (engagée)":""}`,"Ligne enregistrée."))$("dlgL").close();
});
$("lDel").onclick=async()=>{
  const l=lEditing; $("dlgL").close();
  if(l&&await ask(`Supprimer la ligne « ${l.libelle||l.poste} » (${fm(+l.montant||0)}) ?`,"Supprimer"))
    await savePv(pvLines(pvEv).filter(x=>x.id!==l.id),`ligne « ${l.libelle||l.poste} » supprimée`,"Ligne supprimée.");
};
$("pvPrev").onclick=async()=>{
  if(!pvEv)return;
  const fam=famOf(pvEv), y=yearOf(pvEv)||9999;
  const prev=M.events.filter(e=>e.family===fam&&e.year&&e.year<y&&!e.upcoming).sort((a,b)=>b.year-a.year)[0];
  if(!prev){flash(`Aucune édition précédente de « ${fam} » dans le cahier.`,true);return;}
  const cur=pvLines(pvEv);
  if(!await ask(`Créer le prévisionnel de ${pvEv} à partir du réalisé de ${prev.name} (une ligne par poste) ?${cur.length?`\nLes ${cur.length} ligne(s) actuelle(s) seront remplacées.`:""}`,"Créer"))return;
  const lines=[]; let i=0;
  for(const [sens,obj] of [["rec",prev.recCat],["dep",prev.depCat]])for(const [p,v] of Object.entries(obj)){if(p==="Fond de caisse"||v<=0.005)continue;lines.push({id:"l"+Date.now().toString(36)+(i++),sens,poste:p,libelle:`Comme ${prev.name}`,qte:null,pu:null,montant:round2(v),statut:"prevu",echeance:null,note:""});}
  await savePv(lines,`prévisionnel créé depuis le réalisé de ${prev.name} (${lines.length} lignes)`,`${lines.length} ligne(s) reprises de ${prev.name} : ajustez-les.`);
};

/* ================= stock ================= */
const CATS=["Boissons","Alimentaire","Consommables","Goodies & textile","Matériel","Autre"];
const CAT_POSTE={"Boissons":"Boissons","Alimentaire":"Courses & consommables","Consommables":"Courses & consommables","Goodies & textile":"Goodies & textile","Matériel":"Matériel & équipement","Autre":"Divers"};
const MVT={entree:["Réception","good",1],sortie:["Sortie","warn",-1],retour:["Retour","neutral",1],perte:["Perte","bad",-1],retfour:["Retour fournisseur","neutral",-1],inventaire:["Inventaire","neutral",0]};
const MODE_LBL={entree:"Réception d'achat",sortie:"Sortie vers un événement",retour:"Retour d'un événement",perte:"Perte, casse ou offert",retfour:"Retour au fournisseur ou avoir",inventaire:"Inventaire (comptage)",comptev:"Comptage après un événement"};
const qfmt=v=>(Math.round((+v||0)*100)/100).toLocaleString("fr-FR");
let stCat="all", SM={qty:{},pu:{},cat:"all"}, arEditing=null, seEv=null;
const byOrder=(a,b)=>String(a.date||"").localeCompare(String(b.date||""))||(a.ordre||0)-(b.ordre||0);
function stockState(){
  const st=new Map(S.articles.map(a=>[a.id,{qty:0,last:null,cnt:null,since:0}]));
  for(const m of S.mouvements.slice().sort(byOrder)){
    const s=st.get(m.article); if(!s)continue; const q=+m.qte||0;
    if(m.type==="inventaire")s.qty=q; else s.qty=round2(s.qty+(MVT[m.type]?MVT[m.type][2]:0)*q);
    s.last=m.date;
    if(isCount(m)){s.cnt=m.date;s.since=0;}else s.since++;   // quantité connue à cette date, puis calculée
  }
  return st;
}
// un comptage : inventaire, ou consommation déduite d'un comptage après événement
const isCount=m=>m.type==="inventaire"||m.compte===true||/^Comptage après /.test(m.note||"");
const artStatus=(a,q)=>q<=0?["Épuisé","bad"]:(+a.seuil>0&&q<+a.seuil)?["Bas","warn"]:["OK","good"];
const artSort=(a,b)=>(CATS.indexOf(a.categorie)-CATS.indexOf(b.categorie))||String(a.nom).localeCompare(String(b.nom),"fr");
function consoOf(name){
  const per=new Map();
  for(const m of S.mouvements){
    if(!m.evenement||eventKey(m.evenement).parent!==name)continue;
    const a=per.get(m.article)||{out:0,ret:0,loss:0}, q=+m.qte||0;
    if(m.type==="sortie")a.out+=q; else if(m.type==="retour")a.ret+=q; else if(m.type==="perte")a.loss+=q;
    per.set(m.article,a);
  }
  per.forEach(a=>{a.conso=round2(a.out-a.ret+a.loss);});
  return per;
}
function renderStock(){
  const st=stockState(), all=S.articles.slice().sort(artSort), act=all.filter(a=>a.actif!==false);
  const qty=a=>st.get(a.id).qty;
  const val=sumOf(act,a=>Math.max(0,qty(a))*(+a.prixAchat||0));
  const low=act.filter(a=>qty(a)>0&&+a.seuil>0&&qty(a)<+a.seuil), out=act.filter(a=>qty(a)<=0);
  $("stTiles").innerHTML=`
    <div class="tile acc"><h3>Valeur du stock</h3><div class="v">${fm(val)}</div><div class="s">au prix d'achat</div></div>
    <div class="tile"><h3>Articles suivis</h3><div class="v">${act.length}</div><div class="s">${all.length-act.length} inactif(s)</div></div>
    <div class="tile ${low.length?"bad":""}"><h3>Sous le seuil</h3><div class="v">${low.length}</div><div class="s">à racheter</div></div>
    <div class="tile ${out.length?"bad":""}"><h3>Épuisés</h3><div class="v">${out.length}</div><div class="s">stock nul ou négatif</div></div>`;
  const cnt=k=>k==="all"?act.length:k==="dispo"?act.filter(a=>qty(a)>0).length:k==="alerte"?low.length+out.length:k==="inactif"?all.length-act.length:act.filter(a=>a.categorie===k).length;
  $("stCats").innerHTML=[["all","Tous"],["dispo","En stock"],["alerte","À racheter"],...CATS.map(c=>[c,c]),["inactif","Inactifs"]].filter(([k])=>k==="all"||cnt(k)>0).map(([k,l])=>`<button type="button" class="chip ${stCat===k?"on":""}" data-stc="${esc(k)}">${esc(l)} · ${cnt(k)}</button>`).join("");
  const q=strip($("stQ").value), ws=canStock();
  const rows=(stCat==="inactif"?all.filter(a=>a.actif===false):act).filter(a=>(stCat==="all"||stCat==="inactif"||(stCat==="dispo"?qty(a)>0:stCat==="alerte"?(qty(a)<=0||(+a.seuil>0&&qty(a)<+a.seuil)):a.categorie===stCat))&&(!q||strip(a.nom+" "+(a.lieu||"")).includes(q)));
  $("stCount").textContent=`${rows.length} article(s) affiché(s)`;
  $("stTable").innerHTML=`<thead><tr><th>Article</th><th>Catégorie</th><th class="r">Stock</th><th class="r">Seuil</th><th class="r">Prix d'achat</th><th class="r">Valeur</th><th>Compté le</th><th>État</th>${ws?"<th></th>":""}</tr></thead><tbody>${rows.length?rows.map(a=>{
    const s=st.get(a.id), [l,c]=artStatus(a,s.qty);
    return `<tr><td><button type="button" class="link" data-artfi="${esc(a.id)}"><b>${esc(a.nom)}</b></button>${a.lieu?`<div class="small muted">${esc(a.lieu)}</div>`:""}</td><td class="small">${esc(a.categorie||"")}</td><td class="r num"><b>${qfmt(s.qty)}</b> <span class="small muted">${esc(a.unite||"")}</span></td><td class="r num">${+a.seuil?qfmt(a.seuil):"·"}</td><td class="r num">${+a.prixAchat?fm(+a.prixAchat):"·"}</td><td class="r num">${fm(Math.max(0,s.qty)*(+a.prixAchat||0))}</td><td class="small num">${s.cnt?`${fdate(s.cnt)}${s.since?`<div class="small muted">${s.since} mouvement(s) depuis : stock calculé</div>`:""}`:`<span class="muted">jamais</span>${s.last?`<div class="small muted">stock calculé</div>`:""}`}</td><td><span class="pill ${c}">${l}</span></td>${ws?`<td><button type="button" class="mini" data-artmv="${esc(a.id)}">Mouvement</button><button type="button" class="mini" data-arted="${esc(a.id)}">Modifier</button></td>`:""}</tr>`;
  }).join(""):`<tr><td colspan="9" class="muted">${S.articles.length?"Aucun article pour ce filtre.":"Aucun article. Créez-les un par un, ou importez votre liste depuis Excel (bouton « Modèle d'import » pour le format)."}</td></tr>`}</tbody>`;
}
function renderMvts(){
  const nm=id=>(S.articles.find(a=>a.id===id)||{}).nom;
  fillSelect($("mvArt"),"Tous les articles",[...new Set(S.mouvements.map(m=>nm(m.article)||m.articleNom||"?"))].sort((a,b)=>a.localeCompare(b,"fr")));
  fillSelect($("mvEv"),"Tous les événements",[...new Set(S.mouvements.map(m=>m.evenement?eventKey(m.evenement).parent:"").filter(Boolean))].sort());
  const fa=$("mvArt").value, fe=$("mvEv").value, ft=$("mvType").value, ws=canStock();
  const ls=S.mouvements.filter(m=>(!fa||(nm(m.article)||m.articleNom)===fa)&&(!fe||(m.evenement&&eventKey(m.evenement).parent===fe))&&(!ft||m.type===ft)).sort(byOrder).reverse();
  $("mvCount").textContent=`${ls.length} mouvement(s)`;
  $("mvTable").innerHTML=`<thead><tr><th>Date</th><th>Opération</th><th>Article</th><th class="r">Quantité</th><th class="r">Prix unit.</th><th class="r">Valeur</th><th>Événement</th><th>Note</th><th>Saisi par</th>${ws?"<th></th>":""}</tr></thead><tbody>${ls.length?ls.map(m=>{
    const t=MVT[m.type]||["?","neutral",0], a=S.articles.find(x=>x.id===m.article)||{}, q=+m.qte||0;
    const qs=m.type==="inventaire"?`= ${qfmt(q)}${m.ecart!=null&&Math.abs(m.ecart)>0.005?` <span class="small ${m.ecart<0?"neg":"pos"}">(${m.ecart>0?"+":""}${qfmt(m.ecart)})</span>`:""}`:`<span class="${t[2]<0?"neg":"pos"}">${t[2]<0?"−":"+"}${qfmt(q)}</span>`;
    return `<tr><td class="num small">${fdate(m.date)}</td><td><span class="pill ${t[1]}">${t[0]}</span></td><td>${esc(a.nom||m.articleNom||"")} <span class="small muted">${esc(a.unite||"")}</span></td><td class="r num">${qs}</td><td class="r num">${+m.pu?fm(+m.pu):"·"}</td><td class="r num">${+m.pu?fm(q*(+m.pu)):"·"}</td><td class="small">${esc(m.evenement||"")}</td><td class="small muted">${esc(m.note||"")}${m.estime?` <span class="pill neutral" title="Le stock de départ n'avait jamais été compté">estimée</span>`:""}</td><td class="small muted">${esc(m.par||"")}</td>${ws?`<td><button type="button" class="mini danger" data-mvdel="${esc(m.id)}">Supprimer</button></td>`:""}</tr>`;
  }).join(""):`<tr><td colspan="10" class="muted">Aucun mouvement.</td></tr>`}</tbody>`;
}
function prevEditionWithStock(name){
  const fam=famOf(name), y=yearOf(name)||9999;
  const cands=[...new Set(S.mouvements.map(m=>m.evenement?eventKey(m.evenement).parent:"").filter(n=>n&&famOf(n)===fam&&(yearOf(n)||0)<y))];
  return cands.sort((a,b)=>(yearOf(b)||0)-(yearOf(a)||0))[0]||null;
}
function renderStockEv(){
  const names=[...new Set([...pvNames(),...S.mouvements.map(m=>m.evenement?eventKey(m.evenement).parent:"").filter(Boolean),...M.events.map(e=>e.name)])].sort((a,b)=>(yearOf(b)||0)-(yearOf(a)||0)||a.localeCompare(b));
  if(FICHE&&!names.includes(FICHE))names.unshift(FICHE);
  if(!seEv||!names.includes(seEv))seEv=pvNames()[0]||names[0]||null;
  $("seSel").innerHTML=names.map(n=>`<option ${n===seEv?"selected":""}>${esc(n)}</option>`).join("");
  if(!seEv)return;
  const per=consoOf(seEv), st=stockState(), A=new Map(S.articles.map(a=>[a.id,a]));
  const rows=[...per.entries()].map(([id,c])=>({a:A.get(id)||{nom:"(article supprimé)"},c})).sort((x,y)=>artSort(x.a,y.a));
  const cost=r=>r.c.conso*(+r.a.prixAchat||0), theo=r=>+r.a.prixVente>0?r.c.conso*(+r.a.prixVente):0;
  const ev=M.events.find(e=>e.name===seEv), buv=ev?(ev.recCat["Buvette & caisse"]||0):0;
  const cB=sumOf(rows.filter(r=>r.a.categorie==="Boissons"),cost), cT=sumOf(rows,cost), th=sumOf(rows,theo), loss=sumOf(rows,r=>r.c.loss*(+r.a.prixAchat||0));
  $("seTiles").innerHTML=`
    <div class="tile"><h3>Coût des produits consommés</h3><div class="v">${fm(cT)}</div><div class="s">dont pertes ${fm(loss)}</div></div>
    <div class="tile"><h3>Recettes buvette (cahier)</h3><div class="v">${fm(buv)}</div><div class="s">${seEv}</div></div>
    <div class="tile ${buv&&cB?tone(buv-cB):""}"><h3>Marge sur boissons</h3><div class="v ${buv&&cB?cls(buv-cB):""}">${buv&&cB?sg(buv-cB):"·"}</div><div class="s">${buv&&cB?`recettes buvette − boissons consommées (${fm(cB)})`:"nécessite sorties et recettes"}</div></div>
    <div class="tile ${th&&buv?(buv<th-0.005?"bad":"good"):""}"><h3>Recette attendue d'après le stock</h3><div class="v">${th?fm(th):"·"}</div><div class="s">${th?(buv?`caisse ${sg(buv-th)} par rapport au stock vendu`:"consommé × prix de vente"):"renseignez les prix de vente"}</div></div>`;
  const ws=canStock();
  $("seTable").innerHTML=`<thead><tr><th>Article</th><th class="r">Sorti</th><th class="r">Revenu</th><th class="r">Perte</th><th class="r">Consommé</th><th class="r">Coût</th><th class="r">Recette attendue</th></tr></thead><tbody>${rows.length?rows.map(r=>`<tr><td>${esc(r.a.nom)} <span class="small muted">${esc(r.a.unite||"")}</span></td><td class="r num">${qfmt(r.c.out)}</td><td class="r num">${r.c.ret?qfmt(r.c.ret):"·"}</td><td class="r num">${r.c.loss?qfmt(r.c.loss):"·"}</td><td class="r num"><b>${qfmt(r.c.conso)}</b></td><td class="r num">${fm(cost(r))}</td><td class="r num">${theo(r)?fm(theo(r)):"·"}</td></tr>`).join("")+`<tr class="total"><td>Total</td><td></td><td></td><td></td><td></td><td class="r num">${fm(cT)}</td><td class="r num">${th?fm(th):""}</td></tr>`:`<tr><td colspan="7" class="muted">Aucun mouvement de stock pour cet événement.${ws?" Utilisez « Sortie vers l'événement » avant, puis « Retour » après.":""}</td></tr>`}</tbody>`;
  const ref=prevEditionWithStock(seEv);
  $("sePrepTxt").textContent=(ref?`La liste de courses reprend la consommation de ${ref}, compare au stock actuel et classe les achats par fournisseur (Super U, ABD…).`:"La liste de courses compare la consommation d'un événement passé au stock actuel et classe les achats par fournisseur.");
  $("seRef").textContent=ref?`Référence : ${ref}`:"";
}


/* ---------- mouvements (fenêtre multi-articles) ---------- */
function sModeUI(){
  const m=$("sMode").value;
  $("sTitle").textContent=MODE_LBL[m]; $("sEvtF").hidden=m==="inventaire"; $("sCahier").hidden=m!=="entree"||!canWrite();
  $("sCptInfo").hidden=m!=="comptev";
  $("sEvtL").textContent=m==="entree"?"Événement (pour la dépense au cahier)":m==="perte"||m==="retfour"?"Événement (facultatif)":"Événement";
}
function sRowUpdate(id){
  const m=$("sMode").value, a=S.articles.find(x=>x.id===id); if(!a)return;
  const st=stockState().get(id).qty, v=String(SM.qty[id]==null?"":SM.qty[id]).trim(), q=parseNum(v);
  if(m==="comptev"){const c=document.querySelector(`[data-safter="${id}"]`);if(c){const d=round2(st-q);c.innerHTML=v===""?"·":Math.abs(d)<0.005?`<span class="muted">rien</span>`:d>0?`<b>${qfmt(d)}</b>`:`<span class="pos">+${qfmt(-d)} de plus</span>`;}return;}
  const after=v===""?null:m==="inventaire"?q:round2(st+(MVT[m][2])*q);
  const cA=document.querySelector(`[data-safter="${id}"]`); if(cA)cA.innerHTML=after==null?"·":`<span class="${after<0?"neg":""}">${qfmt(after)}</span>${m==="inventaire"&&Math.abs(after-st)>0.005?` <span class="small ${after<st?"neg":"pos"}">(${after>st?"+":""}${qfmt(after-st)})</span>`:""}`;
  const cM=document.querySelector(`[data-smont="${id}"]`); if(cM){const pu=SM.pu[id]!=null?parseNum(SM.pu[id]):(+a.prixAchat||0);cM.textContent=v!==""&&q>0?fm(q*pu):"·";}
}
function sSum(){
  const m=$("sMode").value, items=S.articles.filter(a=>String(SM.qty[a.id]==null?"":SM.qty[a.id]).trim()!=="");
  const val=sumOf(items,a=>{const q=parseNum(SM.qty[a.id]);const pu=m==="entree"&&SM.pu[a.id]!=null?parseNum(SM.pu[a.id]):(+a.prixAchat||0);return m==="inventaire"?0:m==="comptev"?Math.max(0,stockState().get(a.id).qty-q)*pu:q*pu;});
  const L=m==="entree"&&$("sEcr").value==="lien"&&$("sLien").value?S.ecr.concat(S.aregler).find(e=>e.id===$("sLien").value):null;
  const prev=L?sumOf(S.mouvements.filter(x=>x.ecriture===L.id),x=>(+x.qte||0)*(+x.pu||0)):0, ec=L?round2(+L.depense-prev-val):0;
  $("sSum").textContent=`${items.length} article(s) ${m==="comptev"?"compté(s) · consommation estimée":m==="inventaire"?"compté(s) : les autres articles gardent leur stock":"saisi(s) ·"}${m!=="inventaire"?` valeur ${fm(val)}`:""}${L?` · opération ${fm(+L.depense)}${prev?` (déjà en stock : ${fm(prev)})`:""} · ${Math.abs(ec)<0.01?"le compte est bon":ec>0?`reste ${fm(ec)} non détaillé`:`dépasse de ${fm(-ec)}`}`:""}`;
}
function renderMvtTable(){
  const m=$("sMode").value, st=stockState(), q=strip($("sQ").value);
  const cnt=c=>S.articles.filter(a=>a.actif!==false&&(c==="all"||(c==="only"?SM.only&&SM.only.has(a.id):a.categorie===c))).length;
  $("sCats").innerHTML=[...(SM.only?[["only","Sélection"]]:[]),["all","Tous"],...CATS.map(c=>[c,c])].filter(([k])=>cnt(k)>0).map(([k,l])=>`<button type="button" class="chip ${SM.cat===k?"on":""}" data-scat="${esc(k)}">${esc(l)}</button>`).join("");
  const arts=S.articles.filter(a=>a.actif!==false&&(SM.cat==="all"||(SM.cat==="only"?SM.only&&SM.only.has(a.id):a.categorie===SM.cat))&&(!q||strip(a.nom).includes(q))).sort(artSort);
  const ent=m==="entree"||m==="retfour";
  $("sTable").innerHTML=`<thead><tr><th>Article</th><th class="r">${m==="comptev"?"Stock attendu":"Stock actuel"}</th><th>${m==="inventaire"||m==="comptev"?"Quantité comptée":"Quantité"}</th>${ent?"<th>Prix d'achat unitaire (€)</th><th class=\"r\">Montant</th>":""}<th class="r">${m==="inventaire"?"Nouveau stock (écart)":m==="comptev"?"Consommé à l'événement":"Stock après"}</th></tr></thead><tbody>${arts.length?arts.map(a=>`<tr><td>${esc(a.nom)} <span class="small muted">${esc(a.unite||"")}</span></td><td class="r num">${qfmt(st.get(a.id).qty)}${(m==="inventaire"||m==="comptev")?`<div class="small muted">${st.get(a.id).cnt?"compté le "+fdate(st.get(a.id).cnt):"jamais compté"}</div>`:""}</td><td><input type="text" inputmode="decimal" data-sq="${esc(a.id)}" value="${esc(SM.qty[a.id]==null?"":SM.qty[a.id])}" aria-label="Quantité ${esc(a.nom)}" style="width:110px"></td>${ent?`<td><input type="text" inputmode="decimal" data-spu="${esc(a.id)}" value="${esc(SM.pu[a.id]!=null?SM.pu[a.id]:dec(a.prixAchat))}" aria-label="Prix d'achat ${esc(a.nom)}" style="width:110px"></td><td class="r num" data-smont="${esc(a.id)}">·</td>`:""}<td class="r num" data-safter="${esc(a.id)}">·</td></tr>`).join(""):`<tr><td colspan="6" class="muted">${S.articles.length?"Aucun article pour ce filtre.":"Créez d'abord vos articles dans l'onglet État du stock."}</td></tr>`}</tbody>`;
  arts.forEach(a=>sRowUpdate(a.id)); sSum();
}
function openMvt(mode,opt){
  opt=opt||{}; SM={qty:Object.assign({},opt.qty||{}),pu:Object.assign({},opt.pu||{}),cat:opt.only?"only":"all",only:opt.only||null,lien:opt.lien||""};
  $("sMode").value=mode; $("sDate").value=opt.date||today(); setEv($("sEvt"),opt.evt||"",today()); $("sNote").value=opt.note||""; $("sQ").value=opt.q||"";
  $("sType").innerHTML=typeOptions("Virement"); $("sAcc").value="CC"; $("sDes").value=opt.des||""; $("sEcr").value=opt.lien?"lien":"payee"; sEcrUI();
  TK_TXT=opt.ticketTexte||""; TK=opt.ticket&&opt.ticket.length?opt.ticket.map(l=>{const m=tkMatch(l.label,l.ean);return Object.assign({},l,{art:m?m.id:"",sure:!!(m&&m.sure)});}):null; if(TK){TK.ids=[];const L=opt.lien&&S.ecr.concat(S.aregler).find(e=>e.id===opt.lien);TK.tot=L?+L.depense||0:0;tkApply();} renderTk(); $("sErr").hidden=true;
  sModeUI(); renderMvtTable(); $("dlgS").showModal();
}
$("sMode").addEventListener("change",()=>{sModeUI();renderMvtTable();});
function sEcrUI(){const v=$("sEcr").value;document.querySelectorAll("#sCahier .sPayF").forEach(x=>x.hidden=v!=="payee");$("sDes").closest(".field").hidden=v==="non"||v==="lien";$("sLienF").hidden=v!=="lien";if(v==="lien")sLienFill();sSum();}
$("sEcr").addEventListener("change",sEcrUI);
// opérations de dépense proposées au rattachement : celles de l'événement choisi (sinon les 90 derniers jours), payées ou à régler
function sLienFill(){
  const evRaw=$("sEvt").value, ev=evRaw&&evRaw!=="__new"?evRaw:"", cur=SM.lien||$("sLien").value, lim=new Date(Date.now()-90*864e5).toISOString().slice(0,10);
  const all=S.ecr.concat(S.aregler).filter(e=>(+e.depense||0)>0&&(e.id===cur||(ev?eventKey(e.evenement||"").parent===ev:String(e.date||"")>=lim)))
    .sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
  const n=id=>S.mouvements.filter(m=>m.ecriture===id).length;
  $("sLien").innerHTML=all.length?all.map(e=>`<option value="${esc(e.id)}" ${e.id===cur?"selected":""}>${fdate(e.date)} · ${esc(e.designation||"")} · ${fm(+e.depense)}${isAR(e)?" · à régler":""}${n(e.id)?` · ${n(e.id)} article(s) déjà en stock`:""}</option>`).join(""):`<option value="">Aucune dépense${ev?" pour cet événement":" récente"} dans le cahier</option>`;
}
$("sLien").addEventListener("change",()=>{SM.lien=$("sLien").value;sSum();});
$("sEvt").addEventListener("change",()=>{if($("sEcr").value==="lien")sLienFill();});
$("sQ").addEventListener("input",renderMvtTable);
$("sTable").addEventListener("input",e=>{const t=e.target;if(t.dataset.sq){SM.qty[t.dataset.sq]=t.value;sRowUpdate(t.dataset.sq);sSum();}if(t.dataset.spu){SM.pu[t.dataset.spu]=t.value;sRowUpdate(t.dataset.spu);sSum();}});
$("fS").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const m=$("sMode").value, date=$("sDate").value, evtRaw=$("sEvt").value, evt=evtRaw&&evtRaw!=="__new"?evtRaw:"", note=$("sNote").value.trim(), st=stockState(), err=$("sErr");
  const fail=t=>{err.textContent=t;err.hidden=false;};
  const items=S.articles.filter(a=>String(SM.qty[a.id]==null?"":SM.qty[a.id]).trim()!=="").map(a=>({a,q:round2(parseNum(SM.qty[a.id])),pu:m==="entree"&&SM.pu[a.id]!=null&&String(SM.pu[a.id]).trim()!==""?round2(parseNum(SM.pu[a.id])):round2(+a.prixAchat||0)})).filter(x=>m==="inventaire"?x.q>=0:x.q>0);
  if(!items.length)return fail("Saisissez au moins une quantité.");
  if((m==="sortie"||m==="retour"||m==="comptev")&&!evt)return fail("Choisissez l'événement.");
  if(m==="comptev"){
    // stock attendu − quantité comptée = consommé à l'événement (sortie) ; s'il y en a plus que prévu : correction par inventaire
    const ops=[], cons=[], plus=[]; let i=0;
    for(const x of items){const th=st.get(x.a.id).qty, d=round2(th-x.q);
      if(d>0.0005){ops.push({t:"set",col:"mouvements",id:store.newId("mouvements"),data:{date,type:"sortie",article:x.a.id,articleNom:x.a.nom,qte:d,pu:round2(+x.a.prixAchat||0),evenement:evt,note:note||"Comptage après l'événement",compte:true,estime:!st.get(x.a.id).cnt,fournisseur:"",ecriture:"",ecart:null,ordre:Date.now()+i++,par:S.user.nom}});cons.push(`${x.a.nom} ${qfmt(d)}`);}
      else if(d<-0.0005){ops.push({t:"set",col:"mouvements",id:store.newId("mouvements"),data:{date,type:"inventaire",article:x.a.id,articleNom:x.a.nom,qte:x.q,pu:round2(+x.a.prixAchat||0),evenement:"",note:"Comptage après "+evt+" : plus que prévu",compte:true,fournisseur:"",ecriture:"",ecart:round2(x.q-th),ordre:Date.now()+i++,par:S.user.nom}});plus.push(`${x.a.nom} +${qfmt(-d)}`);}
      else ops.push({t:"set",col:"mouvements",id:store.newId("mouvements"),data:{date,type:"inventaire",article:x.a.id,articleNom:x.a.nom,qte:x.q,pu:round2(+x.a.prixAchat||0),evenement:"",note:"Comptage après "+evt,compte:true,fournisseur:"",ecriture:"",ecart:0,ordre:Date.now()+i++,par:S.user.nom}}); // rien de consommé : on note seulement la date du comptage
    }
    if(!ops.length)return fail("Le stock compté est identique au stock attendu : rien à enregistrer.");
    const jr=[{action:"Stock",texte:`Comptage après ${evt} du ${fdate(date)} : consommé ${cons.slice(0,15).join(", ")||"rien"}${plus.length?` ; plus que prévu : ${plus.slice(0,10).join(", ")}`:""}`}];
    if(await run(store.commit(ops,jr),`Comptage enregistré : ${cons.length} article(s) consommé(s) à ${evt}${plus.length?`, ${plus.length} corrigé(s) à la hausse`:""}.`))$("dlgS").close();
    return;
  }
  const ecrMode=$("sEcr").value, lien=m==="entree"&&ecrMode==="lien"?$("sLien").value:"", mkEcr=m==="entree"&&canWrite()&&ecrMode!=="non"&&ecrMode!=="lien", ar=ecrMode==="aregler";
  if(m==="entree"&&ecrMode==="lien"&&!lien)return fail("Choisissez l'opération du cahier à laquelle rattacher ces articles, ou une autre option « Côté argent ».");
  if(mkEcr&&!evt)return fail(`Pour enregistrer la dépense${ar?" à régler":""}, choisissez l'événement auquel elle se rattache, ou choisissez « Rien côté argent ».`);
  const ops=items.map((x,i)=>({t:"set",col:"mouvements",id:store.newId("mouvements"),data:{date,type:m,article:x.a.id,articleNom:x.a.nom,qte:x.q,pu:x.pu,evenement:m==="inventaire"?"":evt,note,fournisseur:m==="entree"||m==="retfour"?note:"",ecriture:lien,ecart:m==="inventaire"?round2(x.q-st.get(x.a.id).qty):null,ordre:Date.now()+i,par:S.user.nom}}));
  if(m==="entree")items.filter(x=>x.pu>0&&Math.abs(x.pu-(+x.a.prixAchat||0))>0.0001).forEach(x=>ops.push({t:"update",col:"articles",id:x.a.id,data:{prixAchat:x.pu}}));
  const lienE=lien?S.ecr.concat(S.aregler).find(e=>e.id===lien):null;
  const jr=[{action:"Stock",texte:`${MODE_LBL[m]} du ${fdate(date)}${evt?" · "+evt:""}${note?" · "+note:""}${lienE?` · rattachée à « ${lienE.designation} » (${fm(+lienE.depense)})`:""} : `+items.slice(0,15).map(x=>`${x.a.nom} ${qfmt(x.q)}`).join(", ")+(items.length>15?"…":"")}];
  if(mkEcr){
    const groups=new Map(); items.forEach(x=>{const p=CAT_POSTE[x.a.categorie]||"Divers";if(!groups.has(p))groups.set(p,[]);groups.get(p).push(x);});
    let i=0; const lot=ar?store.newId("ecritures"):"";
    for(const [poste,xs] of groups){
      const tot=round2(sumOf(xs,x=>x.q*x.pu)); if(!(tot>0))continue;
      const d={compte:$("sAcc").value,date,evenement:evt,designation:($("sDes").value.trim()||("Achat "+(note||"stock")))+(groups.size>1?" – "+poste:""),recette:0,depense:tot,type:ar?"":$("sType").value,commentaire:("Réception de stock : "+xs.map(x=>`${x.a.nom} ${qfmt(x.q)}`).join(", ")).slice(0,240),pointe:false,poste,statut:ar?"aregler":"",fournisseur:note,lot};
      ops.push(opNewEcr(d,i++)); jr.push({action:"Création",texte:(ar?"À régler : ":"")+resume(d)});
    }
  }
  if(TK&&m==="entree"){const map=Object.assign({},P().ticketMap||{});let ch=0;TK.forEach(l=>{if(l.art&&SM.qty[l.art]!=null&&String(SM.qty[l.art]).trim()!==""){const k=tkNorm(l.label);if(k&&map[k]!==l.art){map[k]=l.art;ch++;}if(l.ean&&map["ean:"+l.ean]!==l.art){map["ean:"+l.ean]=l.art;ch++;}}});if(ch)ops.push({t:"merge",col:"parametres",id:"general",data:{ticketMap:map}});}
  if(await run(store.commit(ops,jr),`${MODE_LBL[m]} enregistrée : ${items.length} article(s).`)){$("dlgS").close();TK=null;}
});
$("stIn").onclick=()=>openMvt("entree"); $("stOut").onclick=()=>openMvt("sortie"); $("stRet").onclick=()=>openMvt("retour"); $("stInv").onclick=()=>openMvt("inventaire"); $("stLoss").onclick=()=>openMvt("perte");
$("seOut").onclick=()=>openMvt("sortie",{evt:seEv});
function openComptage(ev){ // articles concernés : achetés, sortis ou prévus pour l'événement
  const ids=new Set(S.mouvements.filter(m=>m.evenement&&eventKey(m.evenement).parent===ev).map(m=>m.article));
  try{coPlan(ev).lines.forEach(l=>ids.add(l.a.id));}catch(e){}
  openMvt("comptev",Object.assign({evt:ev},ids.size?{only:ids}:{}));
}
$("seCpt").onclick=()=>openComptage(seEv); $("seRet").onclick=()=>openMvt("retour",{evt:seEv});
$("stQ").addEventListener("input",renderStock);
$("seSel").addEventListener("change",e=>{seEv=e.target.value;renderStockEv();});
for(const id of ["mvArt","mvEv","mvType"])$(id).addEventListener("change",renderMvts);

/* ---------- articles ---------- */
function openArt(id){
  arEditing=id?S.articles.find(a=>a.id===id):null;
  const a=arEditing||{nom:"",categorie:"Boissons",unite:"",seuil:"",prixAchat:"",prixVente:"",lieu:"",note:"",actif:true};
  $("arTitle").textContent=arEditing?"Modifier l'article":"Nouvel article";
  $("arNom").value=a.nom||""; $("arCat").innerHTML=CATS.map(c=>`<option ${c===a.categorie?"selected":""}>${esc(c)}</option>`).join("");
  $("arUnite").value=a.unite||""; $("arSeuil").value=a.seuil?String(a.seuil).replace(".",","):""; $("arPA").value=dec(a.prixAchat); $("arPV").value=dec(a.prixVente);
  $("arLieu").value=a.lieu||""; $("arNote").value=a.note||""; $("arTarif").innerHTML=tarifOptions(a.tarif||""); $("arRend").value=a.rendement?String(a.rendement).replace(".",","):""; $("arAct").checked=a.actif!==false; $("arInit").value="";
  $("arFour").value=a.fournisseur||""; $("arFour").placeholder=(arEditing&&coFourOf(arEditing))?`dernier achat : ${coFourOf(arEditing)}`:"vide = celui du dernier achat"; $("arCol").value=+a.colisage>1?String(a.colisage).replace(".",","):""; $("fourList").innerHTML=coSuppliers().map(f=>`<option value="${esc(f)}"></option>`).join("");
  renderArtHist(arEditing);
  $("arInitF").hidden=!!arEditing; $("arActL").hidden=!arEditing; $("arDel").hidden=!arEditing; $("arErr").hidden=true;
  $("dlgArt").showModal(); $("arNom").focus();
}
// tous les achats d'un article : date, événement, fournisseur, facture, prix unitaire
function renderArtHist(a){
  const box=$("arHist"), ms=a?S.mouvements.filter(m=>m.article===a.id&&m.type==="entree"&&+m.pu>0).sort((x,y)=>String(y.date).localeCompare(String(x.date))):[];
  box.hidden=!ms.length; if(!ms.length)return;
  const pus=ms.map(m=>+m.pu), mn=Math.min(...pus), mx=Math.max(...pus), last=ms[0], prev=ms.find(m=>Math.abs(+m.pu-+last.pu)>0.005&&m.date<last.date);
  const ev=prev?(+last.pu/+prev.pu-1):null;
  $("arHistS").innerHTML=`Historique des prix d'achat <span class="small muted">· ${ms.length} achat(s) · dernier ${fm(+last.pu)}${mn<mx-0.005?` · de ${fm(mn)} à ${fm(mx)}`:""}</span>${ev!=null?` <span class="pill ${ev>0.03?"bad":ev<-0.03?"good":"neutral"}">${ev>0?"+":""}${(ev*100).toFixed(0)} %</span>`:""}`;
  const w=Math.max(...pus);
  $("arHistT").innerHTML=`<thead><tr><th>Date</th><th>Événement</th><th>Fournisseur</th><th>Facture</th><th class="r">Quantité</th><th class="r">Prix unitaire TTC</th><th></th></tr></thead><tbody>${ms.map(m=>`<tr><td class="num small">${fdate(m.date)}</td><td class="small">${esc(m.evenement?eventKey(m.evenement).parent:"stock")}</td><td class="small">${esc(m.fournisseur||"")}</td><td class="small muted">${esc(m.facture||"")}</td><td class="r num">${qfmt(+m.qte||0)}</td><td class="r num"><b>${fm(+m.pu)}</b></td><td style="width:22%"><div class="svb"><div style="width:${+m.pu/w*100}%" class="${Math.abs(+m.pu-mx)<0.005&&mn<mx-0.005?"over":""}"></div></div></td></tr>`).join("")}</tbody>`;
  box.open=true;
}
$("stNew").onclick=()=>openArt(null);
$("fArt").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const nom=$("arNom").value.trim(), err=$("arErr");
  if(!nom){err.textContent="Saisissez le nom de l'article.";err.hidden=false;return;}
  if(S.articles.some(a=>strip(a.nom)===strip(nom)&&(!arEditing||a.id!==arEditing.id))){err.textContent="Un article porte déjà ce nom.";err.hidden=false;return;}
  const id=arEditing?arEditing.id:store.newId("articles");
  const data={nom,categorie:$("arCat").value,unite:$("arUnite").value.trim(),seuil:round2(parseNum($("arSeuil").value)),prixAchat:round2(parseNum($("arPA").value)),prixVente:round2(parseNum($("arPV").value)),lieu:$("arLieu").value.trim(),note:$("arNote").value.trim(),actif:arEditing?$("arAct").checked:true,tarif:$("arTarif").value,rendement:parseNum($("arRend").value),fournisseur:$("arFour").value.trim(),colisage:Math.max(0,round2(parseNum($("arCol").value)))};
  const ops=[{t:"set",col:"articles",id,data}], init=$("arInit").value.trim();
  if(!arEditing&&init!=="")ops.push({t:"set",col:"mouvements",id:store.newId("mouvements"),data:{date:today(),type:"inventaire",article:id,articleNom:nom,qte:round2(parseNum(init)),pu:data.prixAchat,evenement:"",note:"Stock initial",ecart:round2(parseNum(init)),ordre:Date.now(),par:S.user.nom}});
  if(await run(store.commit(ops,{action:"Stock",texte:`Article « ${nom} » ${arEditing?"modifié":"créé"}${!arEditing&&init!==""?`, stock initial ${qfmt(parseNum(init))}`:""}`}),"Article enregistré."))$("dlgArt").close();
});
$("arDel").onclick=async()=>{
  const a=arEditing; $("dlgArt").close(); if(!a)return;
  const mv=S.mouvements.filter(m=>m.article===a.id);
  if(await ask(`Supprimer l'article « ${a.nom} »${mv.length?` et ses ${mv.length} mouvement(s)`:""} ? Pour le garder dans l'historique, décochez plutôt « Article actif ».`,"Supprimer"))
    await run(store.commit([{t:"delete",col:"articles",id:a.id},...mv.map(m=>({t:"delete",col:"mouvements",id:m.id}))],{action:"Stock",texte:`Article « ${a.nom} » supprimé (${mv.length} mouvements)`}),"Article supprimé.");
};
$("stTpl").onclick=()=>{
  if(typeof XLSX==="undefined"){flash("La bibliothèque Excel n'a pas pu se charger.",true);return;}
  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.aoa_to_sheet([["Article","Catégorie","Unité","Stock","Seuil","Prix d'achat","Prix de vente","Lieu de stockage"],["Bière pression fût 30 L","Boissons","fût",4,2,95,"","Local du comité"],["Coca-Cola 33 cl","Boissons","canette",120,48,0.45,2,"Local du comité"],["Gobelet réutilisable","Consommables","pièce",500,200,0.6,"",""],["Bandana fête","Goodies & textile","pièce",80,20,2.5,5,""]]);
  ws["!cols"]=[{wch:28},{wch:18},{wch:10},{wch:8},{wch:8},{wch:12},{wch:12},{wch:20}];
  XLSX.utils.book_append_sheet(wb,ws,"Articles");
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["Catégories possibles"],...CATS.map(c=>[c])]),"Catégories");
  download(new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),"Modele_import_articles.xlsx");
};
$("stFile").addEventListener("change",async e=>{
  const f=e.target.files[0]; e.target.value=""; if(!f)return;
  try{
    const rows=await readTable(f);
    let h=-1; for(let i=0;i<Math.min(rows.length,20);i++){if((rows[i]||[]).some(c=>/^(article|designation|produit|nom)/.test(strip(c)))){h=i;break;}}
    if(h<0)throw new Error("Colonne « Article » introuvable : partez du modèle d'import.");
    const H=rows[h].map(c=>strip(c)), col=re=>H.findIndex(c=>re.test(c));
    const c={nom:col(/^(article|designation|produit|nom)/),cat:col(/categ/),un:col(/unite/),st:col(/stock|quantit|^qte/),se:col(/seuil|mini/),pa:col(/achat|cout/),pv:col(/vente/),li:col(/lieu|emplacement|rangement/)};
    const get=(r,i)=>i>=0&&r[i]!=null?String(r[i]).trim():"";
    const items=rows.slice(h+1).filter(r=>r&&get(r,c.nom)).map(r=>({nom:get(r,c.nom),cat:get(r,c.cat),un:get(r,c.un),st:get(r,c.st),se:get(r,c.se),pa:get(r,c.pa),pv:get(r,c.pv),li:get(r,c.li)}));
    if(!items.length)throw new Error("Aucun article trouvé sous la ligne des titres.");
    const isNew=it=>!S.articles.some(a=>strip(a.nom)===strip(it.nom));
    const withStock=items.filter(it=>it.st!=="").length;
    if(!await ask(`Importer ${items.length} article(s), dont ${items.filter(isNew).length} nouveau(x) ?${withStock?`\nLes ${withStock} stock(s) indiqué(s) sont enregistrés comme inventaire du ${fdate(today())}.`:""}`,"Importer"))return;
    const ops=[]; let i=0;
    for(const it of items){
      const ex=S.articles.find(a=>strip(a.nom)===strip(it.nom)), id=ex?ex.id:store.newId("articles");
      const catN=CATS.find(x=>strip(x)===strip(it.cat))||(ex?ex.categorie:"Autre");
      const data=Object.assign({},ex?{nom:ex.nom,categorie:ex.categorie,unite:ex.unite||"",seuil:+ex.seuil||0,prixAchat:+ex.prixAchat||0,prixVente:+ex.prixVente||0,lieu:ex.lieu||"",note:ex.note||"",actif:ex.actif!==false,tarif:ex.tarif||"",rendement:+ex.rendement||0,fournisseur:ex.fournisseur||"",colisage:+ex.colisage||0}:{nom:it.nom,unite:"",seuil:0,prixAchat:0,prixVente:0,lieu:"",note:"",actif:true,tarif:"",rendement:0,fournisseur:"",colisage:0},{categorie:catN});
      if(it.un)data.unite=it.un; if(it.se!=="")data.seuil=round2(parseNum(it.se)); if(it.pa!=="")data.prixAchat=round2(parseNum(it.pa)); if(it.pv!=="")data.prixVente=round2(parseNum(it.pv)); if(it.li)data.lieu=it.li;
      ops.push({t:"set",col:"articles",id,data});
      if(it.st!=="")ops.push({t:"set",col:"mouvements",id:store.newId("mouvements"),data:{date:today(),type:"inventaire",article:id,articleNom:data.nom,qte:round2(parseNum(it.st)),pu:data.prixAchat,evenement:"",note:"Import "+f.name,ecart:null,ordre:Date.now()+(i++),par:S.user.nom}});
    }
    await run(store.commit(ops,{action:"Stock",texte:`${f.name} : ${items.length} articles importés`}),`${items.length} article(s) importé(s).`);
  }catch(err){flash(err.message||"Fichier illisible.",true);}
});
async function copyText(txt,ok){try{await navigator.clipboard.writeText(txt);flash(ok);}catch(e){flash("La copie a été refusée par le navigateur.",true);}}
$("stShop").onclick=()=>{
  const st=stockState(), l=S.articles.filter(a=>a.actif!==false&&+a.seuil>0&&st.get(a.id).qty<+a.seuil).sort(artSort);
  if(!l.length){flash("Aucun article sous son seuil.");return;}
  copyText(`Liste de courses (${fdate(today())})\n`+l.map(a=>`- ${a.nom} : ${qfmt(Math.ceil(+a.seuil-st.get(a.id).qty))} ${a.unite||""}`.trim()).join("\n"),`${l.length} article(s) copié(s).`);
};
$("seCourses").onclick=()=>{if(FICHE)location.hash=ficheHash(FICHE,"courses");else{coEv=seEv;location.hash="#courses";}};

/* ================= v17 : liste de courses par fournisseur ================= */
// Prévu = consommation d'un événement de référence × (1 + ajustement) ; à acheter = prévu − stock actuel,
// arrondi au multiple d'achat de l'article. Fournisseur : celui de la fiche article, sinon celui du dernier achat.
// Réglages par événement dans parametres/general.courses[événement] = {ref, adj, qty:{article: prévu saisi}}.
let coEv=null, CO_G=[], CO_LOCAL={};
const CO_NONE="Fournisseur à préciser";
function coSupplierIndex(){
  const cnt=new Map(), lastF=new Map(), lastPu=new Map();
  const addName=(k,f)=>{const c=cnt.get(k)||new Map();c.set(f,(c.get(f)||0)+1);cnt.set(k,c);};
  for(const m of S.mouvements.filter(m=>m.type==="entree").sort(byOrder)){
    const f=String(m.fournisseur||"").replace(/\s+/g," ").trim(); if(!f)continue;
    const k=strip(f); addName(k,f); lastF.set(m.article,k); if(+m.pu>0)lastPu.set(m.article+"|"+k,+m.pu);
  }
  for(const a of S.articles){const f=String(a.fournisseur||"").replace(/\s+/g," ").trim();if(f&&!cnt.has(strip(f)))addName(strip(f),f);}
  const label=new Map([...cnt].map(([k,c])=>[k,[...c].sort((x,y)=>y[1]-x[1])[0][0]]));
  return {label,lastF,lastPu};
}
function coSuppliers(){return [...coSupplierIndex().label.values()].sort((a,b)=>a.localeCompare(b,"fr"));}
function coFourOf(a){const ix=coSupplierIndex(), k=a.fournisseur?strip(a.fournisseur):ix.lastF.get(a.id);return k?(ix.label.get(k)||a.fournisseur||""):"";}
function coEventsWithConso(exclude){
  const last=new Map();
  for(const m of S.mouvements){
    if(!m.evenement||!(m.type==="sortie"||m.type==="perte"||m.type==="entree"))continue;
    const n=eventKey(m.evenement).parent; if(n===exclude)continue;
    const d=String(m.date||""); if(!last.has(n)||d>last.get(n))last.set(n,d);
  }
  return [...last].sort((a,b)=>b[1].localeCompare(a[1])||a[0].localeCompare(b[0])).map(x=>x[0]);
}
// achats faits pour un événement (réceptions moins retours fournisseur), même format que consoOf
function achatsOf(name){
  const per=new Map();
  for(const m of S.mouvements){
    if(!m.evenement||eventKey(m.evenement).parent!==name||!(m.type==="entree"||m.type==="retfour"))continue;
    const a=per.get(m.article)||{conso:0}; a.conso=round2(a.conso+(m.type==="entree"?1:-1)*(+m.qte||0)); per.set(m.article,a);
  }
  return per;
}
const hasSrc=(n,src)=>S.mouvements.some(m=>m.evenement&&eventKey(m.evenement).parent===n&&(src==="ach"?m.type==="entree":(m.type==="sortie"||m.type==="perte")));
function coRefOptions(ev){
  const list=coEventsWithConso(ev), fam=famOf(ev), y=yearOf(ev)||9999;
  const eds=list.filter(n=>famOf(n)===fam&&(yearOf(n)||0)<y).sort((a,b)=>(yearOf(b)||0)-(yearOf(a)||0)).slice(0,3);
  const last=eds[0]||list[0]||null, o=[], ed=eds[0]?"dernière édition":"dernier événement";
  if(last){
    // par défaut : ce qui a été acheté la dernière fois (le comptage n'est pas toujours fait), sinon le consommé
    const src=hasSrc(last,"ach")?"ach":"con";
    o.push(["auto",`${src==="ach"?"Achats":"Consommé"} de la ${ed} : ${last}`,[last],"one",src]);
  }
  const ea=eds.filter(n=>hasSrc(n,"ach")), ec=eds.filter(n=>hasSrc(n,"con"));
  if(ea.length>1)o.push(["amoy",`Achats : moyenne des ${ea.length} dernières éditions`,ea,"moy","ach"]);
  if(ec.length>1){o.push(["moy",`Consommé : moyenne des ${ec.length} dernières éditions`,ec,"moy","con"]);o.push(["max",`Consommé : la plus forte des ${ec.length} dernières éditions`,ec,"max","con"]);}
  for(const n of list){if(hasSrc(n,"ach"))o.push(["ach:"+n,"Achats de "+n,[n],"one","ach"]);if(hasSrc(n,"con"))o.push(["ev:"+n,"Consommé à "+n,[n],"one","con"]);}
  return o;
}
function coRef(ev,key){
  const o=coRefOptions(ev), r=o.find(x=>x[0]===key)||o[0]; if(!r)return null;
  const [k,label,evs,mode,src]=r, per=new Map(), maps=evs.map(src==="ach"?achatsOf:consoOf);
  const ids=new Set(maps.flatMap(m=>[...m.keys()]));
  for(const id of ids){
    const v=maps.map(m=>Math.max(0,(m.get(id)||{conso:0}).conso)).filter(x=>x>0); if(!v.length)continue;
    per.set(id,round2(mode==="moy"?v.reduce((s,x)=>s+x,0)/v.length:Math.max(...v)));  // moyenne sur les éditions où l'article apparaît
  }
  const what=src==="ach"?"acheté pour":"consommé à";
  return {key:k,src,label:mode==="one"?evs[0]:label,short:mode==="one"?`${what} ${evs[0]}`:mode==="moy"?`${what} ${evs.join(", ")} (moyenne)`:`${what} ${evs.join(", ")} (maximum)`,per};
}
const CO_MAPS=["qty","excl","add","rep"];
function coCfg(ev){
  const g=((P().courses||{})[ev])||{}, l=CO_LOCAL[ev]||{}, c=Object.assign({},g,l);
  for(const k of CO_MAPS)c[k]=Object.assign({},g[k]||{},l[k]||{});
  return c;
}
// Remplacements : propres à l'événement (cfg.rep) ou valables partout (parametres.coursesEq) ; null = annulé.
function coRepOf(cfg){const r=Object.assign({},P().coursesEq||{});for(const k in cfg.rep||{})if(cfg.rep[k]&&cfg.rep[k].to)r[k]=cfg.rep[k];for(const k in r)if(!r[k]||!r[k].to)delete r[k];return r;}
async function coSave(patch,texte,eq){
  const ev=coEv; if(!ev)return;
  const mergeInto=cur=>{const n=Object.assign({},cur,patch);for(const k of CO_MAPS)if(patch[k])n[k]=Object.assign({},cur[k]||{},patch[k]);return n;};
  if(!canStock()){CO_LOCAL[ev]=mergeInto(CO_LOCAL[ev]||{});renderCourses();return;}
  const all=JSON.parse(JSON.stringify(P().courses||{})); all[ev]=mergeInto(all[ev]||{});
  const data={courses:all}; if(eq)data.coursesEq=Object.assign(JSON.parse(JSON.stringify(P().coursesEq||{})),eq);
  await run(store.commit([{t:"merge",col:"parametres",id:"general",data}],texte?{action:"Stock",texte}:[]),null);
}
function coPlan(ev){
  const cfg=coCfg(ev), R=coRef(ev,cfg.ref||"auto"), st=stockState(), ix=coSupplierIndex(), adj=+cfg.adj||0, f=1+adj/100;
  const A=new Map(S.articles.map(a=>[a.id,a])), lines=[], seen=new Set(), rep=coRepOf(cfg), removed=[];
  const push=(a,ref,need0,why,from)=>{
    const s=(st.get(a.id)||{qty:0}).qty, old=round2(sumOf(from||[],x=>x.stock/x.ratio)), have=Math.max(0,s)+old, col=+a.colisage>1?+a.colisage:1;
    const ov=cfg.qty[a.id], manual=ov!=null&&ov!==""&&isFinite(+ov);
    const need=manual?+ov:need0, raw=Math.max(0,need-have);
    const buy=raw<=0.005?0:manual?round2(raw):Math.ceil(raw/col-1e-9)*col;
    const fk=a.fournisseur?strip(a.fournisseur):(ix.lastF.get(a.id)||""), fl=fk?(ix.label.get(fk)||a.fournisseur):CO_NONE;
    const pu=(fk&&ix.lastPu.get(a.id+"|"+fk))||+a.prixAchat||0;
    lines.push({a,s,old,ref,need:round2(need),buy,col,manual,why,fk,fl,pu,from:from||[]});
  };
  // consommation de référence, reportée sur l'article de remplacement (converti avec le rapport saisi)
  const agg=new Map();
  if(R)for(const [id,c] of R.per){
    if(!(c>0))continue; const r=rep[id], to=r&&A.get(r.to)?r.to:id, q=to===id?c:c/(+r.ratio||1);
    const x=agg.get(to)||{q:0,from:[]}; x.q+=q; if(to!==id)x.from.push({id,nom:(A.get(id)||{nom:"(article supprimé)"}).nom,ratio:+r.ratio||1,c,stock:Math.max(0,(st.get(id)||{qty:0}).qty),glob:!(cfg.rep&&cfg.rep[id])}); agg.set(to,x);
  }
  for(const [id,x] of agg){const a=A.get(id);if(!a)continue;if(cfg.excl[id]){removed.push(a);continue;}if(a.actif===false&&!x.from.length)continue;seen.add(id);push(a,round2(x.q),x.q*f,"ref",x.from);}
  for(const id in cfg.add){const a=A.get(id);if(!cfg.add[id]||!a||seen.has(id))continue;if(cfg.excl[id]){removed.push(a);continue;}seen.add(id);push(a,null,0,"ajout");}
  if($("coSeuil").checked)for(const a of S.articles){if(a.actif===false||seen.has(a.id)||!(+a.seuil>0))continue;if((st.get(a.id)||{qty:0}).qty<+a.seuil){if(cfg.excl[a.id]){removed.push(a);continue;}seen.add(a.id);push(a,null,+a.seuil,"seuil");}}
  return {cfg,R,adj,lines,removed,rep};
}
function renderCourses(){
  const names=[...new Set([...pvNames(),...S.mouvements.map(m=>m.evenement?eventKey(m.evenement).parent:"").filter(Boolean),...M.events.map(e=>e.name)])].sort((a,b)=>(yearOf(b)||0)-(yearOf(a)||0)||a.localeCompare(b));
  if(FICHE&&!names.includes(FICHE))names.unshift(FICHE);
  if(!coEv||!names.includes(coEv))coEv=pvNames()[0]||names[0]||null;
  $("coSel").innerHTML=names.map(n=>`<option ${n===coEv?"selected":""}>${esc(n)}</option>`).join("");
  $("fourList").innerHTML=coSuppliers().map(f=>`<option value="${esc(f)}"></option>`).join("");
  if(!coEv){$("coGroups").innerHTML=`<div class="card"><p class="muted" style="margin:0">Créez d'abord un événement.</p></div>`;return;}
  const {cfg,R,adj,lines,removed}=coPlan(coEv), ws=canStock(), opts=coRefOptions(coEv);
  $("coRef").innerHTML=opts.length?opts.map(([k,l])=>`<option value="${esc(k)}" ${R&&k===R.key?"selected":""}>${esc(l)}</option>`).join(""):`<option value="">Aucun événement passé avec des sorties de stock</option>`;
  $("coRef").disabled=!opts.length;
  if(document.activeElement!==$("coAdj"))$("coAdj").value=adj?String(adj).replace(".",","):"";
  const nMan=lines.filter(l=>l.manual).length; $("coReset").hidden=!nMan; $("coReset").textContent=`Effacer les quantités modifiées (${nMan})`;
  $("coTxt").textContent=R?`Prévu = ${R.short}${adj?` ${adj>0?"+":"−"} ${Math.abs(adj)} %`:""}. À acheter = prévu − stock actuel, arrondi au multiple d'achat de l'article. Fournisseur : celui de la fiche article, sinon celui du dernier achat, au dernier prix payé chez lui. « Enregistrer l'achat » ouvre la réception de stock préremplie : corrigez d'après le ticket, la liste se met à jour.`
    :"Aucun événement passé n'a d'achats ni de sorties de stock enregistrés : la liste ne reprend que les articles sous leur seuil. Faites les sorties et retours de stock pendant les événements (ou importez les factures en « consommées ») pour que la liste se calcule ensuite toute seule.";
  const groups=new Map();
  for(const l of lines){const k=l.fk||"~";if(!groups.has(k))groups.set(k,{key:k,label:l.fl,lines:[]});groups.get(k).lines.push(l);}
  CO_G=[...groups.values()].map(g=>Object.assign(g,{tot:sumOf(g.lines,l=>l.buy*l.pu),n:g.lines.filter(l=>l.buy>0).length}))
    .sort((x,y)=>(x.key==="~")-(y.key==="~")||(y.n>0)-(x.n>0)||y.tot-x.tot||x.label.localeCompare(y.label,"fr"));
  CO_G.forEach(g=>g.lines.sort((x,y)=>artSort(x.a,y.a)));
  const buys=lines.filter(l=>l.buy>0), tot=sumOf(buys,l=>l.buy*l.pu), none=buys.filter(l=>!l.fk).length, noPrice=buys.filter(l=>!l.pu).length;
  $("coTiles").innerHTML=`
    <div class="tile acc"><h3>Coût estimé des courses</h3><div class="v">${fm(tot)}</div><div class="s">${noPrice?`${noPrice} article(s) sans prix connu`:"aux derniers prix payés"}</div></div>
    <div class="tile"><h3>Articles à acheter</h3><div class="v">${buys.length}</div><div class="s">sur ${lines.length} suivis pour l'événement</div></div>
    <div class="tile"><h3>Fournisseurs</h3><div class="v">${CO_G.filter(g=>g.n&&g.key!=="~").length}</div><div class="s">${esc(CO_G.filter(g=>g.n&&g.key!=="~").map(g=>g.label).slice(0,4).join(", ")||"·")}</div></div>
    <div class="tile ${none?"bad":""}"><h3>Fournisseur à préciser</h3><div class="v">${none}</div><div class="s">${none?"renseignez-le dans la liste":"tous les articles sont rattachés"}</div></div>`;
  const all=$("coAll").checked, refH=R?(R.src==="ach"?(R.key==="amoy"?"Acheté (moyenne)":`Acheté pour ${esc(R.label)}`):R.key==="moy"?"Consommé (moyenne)":R.key==="max"?"Consommé (maximum)":`Consommé à ${esc(R.label)}`):"Seuil";
  const vis=CO_G.map((g,i)=>({g,i,ls:g.lines.filter(l=>all||l.buy>0)})).filter(x=>x.ls.length);
  $("coGroups").innerHTML=vis.length?vis.map(({g,i,ls})=>`<div class="card co-g"><div class="row between"><h2>${esc(g.label)} <span class="small muted">· ${g.n} article(s)${g.tot?` · ≈ ${fm(g.tot)}`:""}</span></h2>
    <div class="row co-act">${g.n?`<button type="button" class="mini" data-cocopy="${i}">Copier</button>${navigator.share?`<button type="button" class="mini" data-coshare="${i}">Partager</button>`:""}${ws?`<button type="button" class="mini primary" data-corec="${i}">Enregistrer l'achat</button>`:""}`:""}</div></div>
    <div class="scroll"><table><thead><tr><th>Article</th><th class="r">En stock</th><th class="r">${refH}</th><th class="r">Prévu</th><th class="r">À acheter</th><th class="r">Prix unit.</th><th class="r">Coût estimé</th><th>Fournisseur</th></tr></thead><tbody>${ls.map(l=>`<tr><td style="min-width:190px">${esc(l.a.nom)} <span class="small muted">${esc(l.a.unite||"")}</span>${l.why==="seuil"?` <span class="pill warn">sous le seuil</span>`:""}${l.why==="ajout"?` <span class="pill good">ajouté</span>`:""}${l.from.map(x=>`<div class="small muted">remplace ${esc(x.nom)} (consommé ${qfmt(x.c)}${x.stock?`, en stock ${qfmt(x.stock)}`:""}${x.ratio!==1?`, ÷ ${qfmt(x.ratio)}`:""}) <button type="button" class="link small co-act" data-counrep="${esc(x.id)}">annuler</button></div>`).join("")}<div class="small co-act"><button type="button" class="link small" data-corep="${esc(l.a.id)}">Remplacer</button> · <button type="button" class="link small neg" data-codel="${esc(l.a.id)}">Retirer</button></div>${l.manual&&l.why!=="ajout"?` <span class="pill neutral">modifié</span>`:""}</td>
      <td class="r num">${qfmt(l.s)}${l.old?`<div class="small muted">+ ${qfmt(l.old)} ancien format</div>`:""}</td><td class="r num">${l.ref!=null?qfmt(l.ref):l.why==="seuil"?`seuil ${qfmt(l.a.seuil)}`:"·"}</td>
      <td class="r num">${`<input type="text" inputmode="decimal" data-coq="${esc(l.a.id)}" value="${esc(String(l.need).replace(".",","))}" aria-label="Quantité prévue ${esc(l.a.nom)}" style="width:80px;text-align:right">`}</td>
      <td class="r num"><b>${l.buy?qfmt(l.buy):"·"}</b>${l.buy&&l.col>1&&!l.manual?`<div class="small muted">${qfmt(l.buy/l.col)} × ${qfmt(l.col)}</div>`:""}</td>
      <td class="r num">${l.pu?fm(l.pu):"·"}</td><td class="r num">${l.buy&&l.pu?fm(l.buy*l.pu):"·"}</td>
      <td>${ws?`<input type="text" list="fourList" data-cof="${esc(l.a.id)}" value="${esc(l.a.fournisseur||"")}" placeholder="${esc(l.fk?l.fl:"à préciser")}" aria-label="Fournisseur ${esc(l.a.nom)}" style="width:140px">`:`<span class="small">${esc(l.fk?l.fl:"·")}</span>`}</td></tr>`).join("")}
      <tr class="total"><td colspan="6">Total ${esc(g.label)}</td><td class="r num">${fm(g.tot)}</td><td></td></tr></tbody></table></div></div>`).join("")
    :`<div class="card"><p class="muted" style="margin:0">${lines.length?"Le stock actuel couvre toute la consommation prévue : rien à acheter.":"Aucun article à prévoir pour cet événement."}</p></div>`;
  $("coRemoved").hidden=!removed.length;
  $("coRemoved").innerHTML=removed.length?`<span class="small muted">Retirés de la liste :</span> `+removed.sort(artSort).map(a=>`<span class="chip">${esc(a.nom)} <button type="button" class="link small" data-counex="${esc(a.id)}">rétablir</button></span>`).join(" "):"";
  CO_LINES=new Map(lines.map(l=>[l.a.id,l])); CO_REMOVED=new Set(removed.map(a=>a.id));
  renderCoStock();

}
function coText(g){return `${g.label}${g.tot?` (≈ ${fm(g.tot)})`:""}\n`+g.lines.filter(l=>l.buy>0).map(l=>`- ${l.a.nom} : ${qfmt(l.buy)} ${l.a.unite||""}`.trim()).join("\n");}
function coHead(){const {R,adj}=coPlan(coEv);return `Courses pour ${coEv}${R?` (d'après ce qui a été ${R.short}${adj?`, ${adj>0?"+":"−"}${Math.abs(adj)} %`:""})`:""}`;}
$("coSel").addEventListener("change",e=>{coEv=e.target.value;renderCourses();});
$("coRef").addEventListener("change",e=>{const o=e.target.selectedOptions[0];coSave({ref:e.target.value},`Courses ${coEv} : calcul d'après ${o?o.textContent:e.target.value}`);});
$("coAdj").addEventListener("change",e=>{const v=round2(parseNum(e.target.value));coSave({adj:v},`Courses ${coEv} : ajustement de la fréquentation ${v>0?"+":""}${v} %`);});
$("coSeuil").addEventListener("change",renderCourses); $("coAll").addEventListener("change",renderCourses);
$("coPrint").onclick=()=>window.print();
$("coCopy").onclick=()=>{const gs=CO_G.filter(g=>g.n);if(!gs.length){flash("Rien à acheter.");return;}copyText(coHead()+"\n\n"+gs.map(coText).join("\n\n"),`Liste copiée : ${gs.length} fournisseur(s).`);};
$("coReset").onclick=async()=>{const q=coCfg(coEv).qty, z={};for(const k in q)if(q[k]!=null)z[k]=null;if(!Object.keys(z).length)return;if(await ask(`Revenir aux quantités calculées pour ${coEv} ?`,"Effacer")){if(CO_LOCAL[coEv])delete CO_LOCAL[coEv].qty;if(canStock())coSave({qty:z},`Courses ${coEv} : quantités modifiées effacées`);else renderCourses();}};
$("coGroups").addEventListener("change",e=>{
  const t=e.target;
  if(t.dataset.coq){const id=t.dataset.coq, v=String(t.value).trim();coSave({qty:{[id]:v===""?null:round2(parseNum(v))}});return;}
  if(t.dataset.cof&&canStock()){const a=S.articles.find(x=>x.id===t.dataset.cof);if(!a)return;const v=String(t.value).replace(/\s+/g," ").trim();
    run(store.commit([{t:"update",col:"articles",id:a.id,data:{fournisseur:v}}],{action:"Stock",texte:`Article « ${a.nom} » : fournisseur habituel ${v||"retiré (dernier achat)"}`}),v?`${a.nom} : acheté chez ${v}.`:`${a.nom} : fournisseur du dernier achat.`);}
});
$("coGroups").addEventListener("click",e=>{
  let t;
  if((t=e.target.closest("[data-cocopy]"))){const g=CO_G[+t.dataset.cocopy];if(g)copyText(coHead()+"\n\n"+coText(g),`Liste ${g.label} copiée.`);return;}
  if((t=e.target.closest("[data-coshare]"))){const g=CO_G[+t.dataset.coshare];if(g)navigator.share({title:`Courses ${g.label}`,text:coHead()+"\n\n"+coText(g)}).catch(()=>{});return;}
  if((t=e.target.closest("[data-corec]"))){const g=CO_G[+t.dataset.corec];if(!g)return;const ls=g.lines.filter(l=>l.buy>0);
    openMvt("entree",{evt:coEv,note:g.key==="~"?"":g.label,des:`Courses ${g.key==="~"?"":g.label+" "}– ${coEv}`,qty:Object.fromEntries(ls.map(l=>[l.a.id,String(l.buy).replace(".",",")])),pu:Object.fromEntries(ls.map(l=>[l.a.id,dec(l.pu)])),only:new Set(ls.map(l=>l.a.id))});}
});

/* liste de courses : visu du stock, ajout, retrait et remplacement d'articles */
let CO_LINES=new Map(), CO_REMOVED=new Set(), coStCat="all", coStAv="dispo", COP={mode:"add",from:null,sel:null,cat:"all",av:"all"};
function coCatChips(cat,attr){
  const act=S.articles.filter(a=>a.actif!==false);
  return [["all","Tous"],...CATS.map(c=>[c,c])].map(([k,l])=>[k,l,k==="all"?act.length:act.filter(a=>a.categorie===k).length]).filter(x=>x[2]>0).map(([k,l,n])=>`<button type="button" class="chip ${cat===k?"on":""}" ${attr}="${esc(k)}">${esc(l)} · ${n}</button>`).join("");
}
const CO_AV=[["all","Tous"],["dispo","En stock"],["vide","Épuisés"]];
function coAvChips(av,attr,cat){
  const st=stockState(), q=a=>(st.get(a.id)||{qty:0}).qty, act=S.articles.filter(a=>a.actif!==false&&(cat==="all"||a.categorie===cat));
  const n=k=>k==="all"?act.length:act.filter(a=>k==="dispo"?q(a)>0:q(a)<=0).length;
  return CO_AV.map(([k,l])=>`<button type="button" class="chip ${av===k?"on":""}" ${attr}="${k}">${l} · ${n(k)}</button>`).join("");
}
function coStockRows(cat,q,ix,av){
  const st=stockState(), qt=a=>(st.get(a.id)||{qty:0}).qty;
  return S.articles.filter(a=>a.actif!==false&&(cat==="all"||a.categorie===cat)&&(!av||av==="all"||(av==="dispo"?qt(a)>0:qt(a)<=0))&&(!q||strip(a.nom+" "+(a.fournisseur||"")+" "+(a.lieu||"")+" "+(a.unite||"")).includes(q))).sort(artSort)
    .map(a=>{const k=a.fournisseur?strip(a.fournisseur):ix.lastF.get(a.id);return {a,s:(st.get(a.id)||{qty:0}).qty,four:k?(ix.label.get(k)||a.fournisseur):""};});
}
function renderCoStock(){
  const ix=coSupplierIndex(), rows=coStockRows(coStCat,strip($("coStQ").value),ix,coStAv);
  $("coStAv").innerHTML=coAvChips(coStAv,"data-costav",coStCat); $("coStCats").innerHTML=coCatChips(coStCat,"data-costc"); $("coStCount").textContent=`${rows.length} article(s)`;
  $("coStTable").innerHTML=`<thead><tr><th>Article</th><th>Catégorie</th><th class="r">En stock</th><th class="r">Seuil</th><th>Fournisseur</th><th>Dans la liste</th><th></th></tr></thead><tbody>${rows.map(({a,s,four})=>{
    const l=CO_LINES.get(a.id), [sl,sc]=artStatus(a,s), out=CO_REMOVED.has(a.id);
    return `<tr><td>${esc(a.nom)} <span class="small muted">${esc(a.unite||"")}</span>${a.lieu?`<div class="small muted">${esc(a.lieu)}</div>`:""}</td><td class="small">${esc(a.categorie||"")}</td><td class="r num"><b>${qfmt(s)}</b> <span class="pill ${sc}">${sl}</span></td><td class="r num">${+a.seuil?qfmt(a.seuil):"·"}</td><td class="small">${esc(four||"·")}</td><td class="small">${l?(l.buy?`à acheter : <b>${qfmt(l.buy)}</b>`:"stock suffisant"):out?"retiré":"·"}</td><td>${l?"":out?`<button type="button" class="mini" data-counex="${esc(a.id)}">Rétablir</button>`:`<button type="button" class="mini" data-coadd="${esc(a.id)}">+ Ajouter</button>`}</td></tr>`;
  }).join("")||`<tr><td colspan="7" class="muted">${S.articles.length?(coStAv==="dispo"?"Aucun article en stock pour ce filtre.":"Aucun article pour ce filtre."):"Aucun article en stock."}</td></tr>`}</tbody>`;
}
function openCoPick(mode,id){
  COP={mode,from:mode==="rep"?id:null,sel:mode==="add"?id||null:null,cat:"all",av:"all"};
  if(mode==="rep"){
    const a=S.articles.find(x=>x.id===id)||{nom:"?"}, l=CO_LINES.get(id);
    $("coPT").textContent=`Remplacer « ${a.nom} »`;
    $("coPInfo").innerHTML=`Choisissez l'article du stock qui remplace <b>${esc(a.nom)}</b>${l&&l.ref!=null?` (consommé : ${qfmt(l.ref)} ${esc(a.unite||"")})`:""}. Sa quantité est reportée sur l'article choisi, convertie avec le rapport ci-dessous (ex. canettes vers packs de 24 : 24).`;
    $("coPAllF").hidden=!canStock(); $("coPAll").checked=true; $("coPN").value="1"; $("coPOk").textContent="Remplacer";
  } else {
    $("coPT").textContent="Ajouter un article à la liste";
    $("coPInfo").textContent="Choisissez un article du stock et la quantité prévue pour l'événement : le stock actuel en sera déduit.";
    $("coPAllF").hidden=true; $("coPN").value=""; $("coPOk").textContent="Ajouter";
  }
  $("coPQ").value=""; $("coPErr").hidden=true; coPickLabel(); renderCoPick(); $("dlgCoP").showModal();
  const s=$("coPTable").querySelector("tr[data-copick].on"); if(s)s.scrollIntoView({block:"center"}); else $("coPQ").focus();
}
function coPickLabel(){
  const a=S.articles.find(x=>x.id===COP.sel), f=S.articles.find(x=>x.id===COP.from);
  $("coPNL").textContent=COP.mode==="rep"?`1 ${a&&a.unite||"unité du nouvel article"} = combien de ${f&&f.unite||"unités de l'ancien"} ?`:`Quantité prévue${a&&a.unite?` (${a.unite})`:""}`;
}
function renderCoPick(){
  $("coPAv").innerHTML=coAvChips(COP.av,"data-copav",COP.cat); $("coPCats").innerHTML=coCatChips(COP.cat,"data-copc");
  const rows=coStockRows(COP.cat,strip($("coPQ").value),coSupplierIndex(),COP.av).filter(r=>r.a.id!==COP.from||false);
  $("coPTable").innerHTML=`<thead><tr><th></th><th>Article</th><th>Catégorie</th><th class="r">En stock</th><th>Fournisseur</th><th>Dans la liste</th></tr></thead><tbody>${rows.map(({a,s,four})=>`<tr data-copick="${esc(a.id)}" class="${COP.sel===a.id?"on":""}" style="cursor:pointer${COP.sel===a.id?";background:var(--accent-soft)":""}"><td><input type="radio" name="coPA" ${COP.sel===a.id?"checked":""} aria-label="${esc(a.nom)}" style="width:auto"></td><td>${esc(a.nom)} <span class="small muted">${esc(a.unite||"")}</span></td><td class="small">${esc(a.categorie||"")}</td><td class="r num">${qfmt(s)}</td><td class="small">${esc(four||"")}</td><td class="small">${CO_LINES.has(a.id)?"oui":""}</td></tr>`).join("")||`<tr><td colspan="6" class="muted">Aucun article : créez-le d'abord dans Stock › Articles.</td></tr>`}</tbody>`;
}
$("coPQ").addEventListener("input",renderCoPick);
$("coStQ").addEventListener("input",renderCoStock);
$("dlgCoP").addEventListener("click",e=>{
  let t;
  if((t=e.target.closest("[data-copc]"))){COP.cat=t.dataset.copc;renderCoPick();return;}
  if((t=e.target.closest("[data-copav]"))){COP.av=t.dataset.copav;renderCoPick();return;}
  if((t=e.target.closest("[data-copick]"))){COP.sel=t.dataset.copick;coPickLabel();renderCoPick();$("coPN").focus();}
});
$("fCoP").addEventListener("submit",async e=>{
  e.preventDefault();
  const err=$("coPErr"), fail=t=>{err.textContent=t;err.hidden=false;};
  const a=S.articles.find(x=>x.id===COP.sel); if(!a)return fail("Choisissez un article dans la liste.");
  const raw=$("coPN").value.trim(), n=round2(parseNum(raw));
  if(COP.mode==="rep"){
    const f=S.articles.find(x=>x.id===COP.from)||{nom:"?"}, l=CO_LINES.get(COP.from);
    if(!(n>0))return fail("Indiquez le rapport de conversion (1 si même format).");
    const conv=n!==1?` (1 ${a.unite||"unité"} = ${qfmt(n)} ${f.unite||"unités"})`:"";
    $("dlgCoP").close();
    if(l&&l.why!=="ref"){ // article ajouté ou sous le seuil : simple échange dans la liste de cet événement
      await coSave({excl:{[f.id]:true},add:{[a.id]:true},qty:{[a.id]:round2(l.need/n)}},`Courses ${coEv} : « ${f.nom} » remplacé par « ${a.nom} »${conv}`);return;}
    const r={to:a.id,ratio:n};
    if(canStock()&&$("coPAll").checked)await coSave({rep:{[f.id]:null}},`Courses : « ${f.nom} » remplacé par « ${a.nom} »${conv} pour tous les événements`,{[f.id]:r});
    else await coSave({rep:{[f.id]:r}},`Courses ${coEv} : « ${f.nom} » remplacé par « ${a.nom} »${conv}`);
  } else {
    $("dlgCoP").close();
    await coSave(Object.assign({add:{[a.id]:true},excl:{[a.id]:null}},raw!==""?{qty:{[a.id]:n}}:{}),`Courses ${coEv} : « ${a.nom} » ajouté${raw!==""?` (${qfmt(n)} ${a.unite||""})`:""}`);
  }
});
$("coAddBtn").onclick=()=>openCoPick("add");
$("v-courses").addEventListener("click",async e=>{
  let t; const nm=id=>(S.articles.find(x=>x.id===id)||{nom:"?"}).nom;
  if((t=e.target.closest("[data-costc]"))){coStCat=t.dataset.costc;renderCoStock();return;}
  if((t=e.target.closest("[data-costav]"))){coStAv=t.dataset.costav;renderCoStock();return;}
  if((t=e.target.closest("[data-coadd]"))){openCoPick("add",t.dataset.coadd);return;}
  if((t=e.target.closest("[data-corep]"))){openCoPick("rep",t.dataset.corep);return;}
  if((t=e.target.closest("[data-codel]"))){const id=t.dataset.codel;coSave({excl:{[id]:true},add:{[id]:null}},`Courses ${coEv} : « ${nm(id)} » retiré de la liste`);return;}
  if((t=e.target.closest("[data-counex]"))){const id=t.dataset.counex;coSave({excl:{[id]:null}},`Courses ${coEv} : « ${nm(id)} » rétabli`);return;}
  if((t=e.target.closest("[data-counrep]"))){
    const id=t.dataset.counrep, glob=!!((P().coursesEq||{})[id]||{}).to;
    if(glob&&!await ask(`Annuler le remplacement de « ${nm(id)} » pour tous les événements ?`,"Annuler le remplacement"))return;
    coSave({rep:{[id]:null}},`Courses : remplacement de « ${nm(id)} » annulé`,glob&&canStock()?{[id]:null}:null);return;}
});

/* ---------- clics de la partie stock et prévisionnel ---------- */
document.addEventListener("click",async e=>{
  let t;
  if((t=e.target.closest("[data-pvl]"))){openLine(t.dataset.pvl);return;}
  if((t=e.target.closest("[data-stc]"))){stCat=t.dataset.stc;renderStock();return;}
  if((t=e.target.closest("[data-scat]"))){SM.cat=t.dataset.scat;renderMvtTable();return;}
  if((t=e.target.closest("[data-arted]"))){openArt(t.dataset.arted);return;}
  if((t=e.target.closest("[data-artmv]"))){const a=S.articles.find(x=>x.id===t.dataset.artmv);openMvt("entree",{q:a?a.nom:""});return;}
  if((t=e.target.closest("[data-mvdel]"))){
    const m=S.mouvements.find(x=>x.id===t.dataset.mvdel); if(!m)return;
    const a=S.articles.find(x=>x.id===m.article)||{nom:m.articleNom};
    if(await ask(`Supprimer ce mouvement : ${(MVT[m.type]||["?"])[0]} de ${qfmt(m.qte)} « ${a.nom} » du ${fdate(m.date)} ? Le stock sera recalculé.`,"Supprimer"))
      await run(store.commit([{t:"delete",col:"mouvements",id:m.id}],{action:"Stock",texte:`Mouvement supprimé : ${(MVT[m.type]||["?"])[0]} ${qfmt(m.qte)} ${a.nom} du ${fdate(m.date)}`}),"Mouvement supprimé.");
  }
});

/* ================= analyse buvette ================= */
const DEFAULT_TARIFS=[
  {id:"pression-verre",nom:"Bière pression – verre",famille:"Bière pression",prix:2.5},
  {id:"pression-pichet",nom:"Bière pression – pichet 1,5 L",famille:"Bière pression",prix:14},
  {id:"panache",nom:"Panaché",famille:"Bière pression",prix:2.5},
  {id:"heineken",nom:"Heineken bouteille",famille:"Bière bouteille",prix:2.5},
  {id:"heineken-caisse",nom:"Heineken caisse de 20",famille:"Bière bouteille",prix:45},
  {id:"desperados",nom:"Desperados",famille:"Bière bouteille",prix:3.5},
  {id:"get-bouteille",nom:"GET 27 bouteille + Perrier",famille:"GET 27",prix:35},
  {id:"get-verre",nom:"GET 27 verre + Perrier",famille:"GET 27",prix:3.5},
  {id:"sangria-verre",nom:"Sangria – verre",famille:"Sangria",prix:2},
  {id:"sangria-pichet",nom:"Sangria – pichet 1,5 L",famille:"Sangria",prix:10},
  {id:"vin-verre",nom:"Muscat, vins, blanquette – verre",famille:"Vins & blanquette",prix:2},
  {id:"vin-bouteille",nom:"Muscat, vins, blanquette – bouteille",famille:"Vins & blanquette",prix:12},
  {id:"soft",nom:"Softs – verre",famille:"Softs",prix:2},
  {id:"sirop",nom:"Sirop à l'eau – verre",famille:"Softs",prix:2},
  {id:"eau-50",nom:"Eau 50 cl",famille:"Eau",prix:1},
  {id:"eau-150",nom:"Eau 1,5 L",famille:"Eau",prix:2}
];
const FAMILLES=["Bière pression","Bière bouteille","GET 27","Sangria","Vins & blanquette","Softs","Eau","Autre"];
const tarifs=()=>(P().tarifs&&P().tarifs.length?P().tarifs:DEFAULT_TARIFS);
const tarifOf=id=>tarifs().find(t=>t.id===id)||null;
// prix pratiqué pour un événement donné (sinon celui de la grille)
const prixEvOf=ev=>(P().prixEv&&P().prixEv[ev])||{};
const prixPour=(ev,t)=>{const v=prixEvOf(ev)[t.id];return v!=null&&v!==""?+v:(+t.prix||0);};
async function savePrixEv(ev,patch,msg){
  const all=JSON.parse(JSON.stringify(P().prixEv||{})), cur=Object.assign({},all[ev]||{},patch);
  for(const k of Object.keys(cur))if(cur[k]==null)delete cur[k];
  all[ev]=cur; return run(store.commit([{t:"merge",col:"parametres",id:"general",data:{prixEv:all}}],{action:"Réglages",texte:msg}),"Prix enregistré.");
}
function tarifOptions(cur){return `<option value="">Non vendu à la buvette (repas, usage interne…)</option>`+FAMILLES.map(f=>{const ts=tarifs().filter(t=>(t.famille||"Autre")===f);return ts.length?`<optgroup label="${esc(f)}">${ts.map(t=>`<option value="${esc(t.id)}" ${t.id===cur?"selected":""}>${esc(t.nom)} · ${fm(+t.prix||0)}</option>`).join("")}</optgroup>`:"";}).join("");}
let bvEv=null, TG=null;
function bvEvents(){
  const s=new Set(S.mouvements.filter(m=>m.evenement&&(m.type==="sortie"||m.type==="entree")).map(m=>eventKey(m.evenement).parent));
  return [...s].sort((a,b)=>(yearOf(b)||0)-(yearOf(a)||0)||a.localeCompare(b));
}
function bvData(name){
  // par article : consommé pour l'événement, valorisé au prix d'achat net de l'événement (achats − avoirs)
  const per=consoOf(name), A=new Map(S.articles.map(a=>[a.id,a])), buy=new Map();
  for(const m of S.mouvements){
    if(!m.evenement||eventKey(m.evenement).parent!==name)continue;
    if(m.type!=="entree"&&m.type!=="retfour")continue;
    const b=buy.get(m.article)||{q:0,v:0,f:new Set()}, s=m.type==="entree"?1:-1;
    b.q+=s*(+m.qte||0); b.v+=s*(+m.qte||0)*(+m.pu||0); if(m.fournisseur)b.f.add(m.fournisseur); buy.set(m.article,b);
  }
  const rows=[];
  per.forEach((c,id)=>{
    const a=A.get(id); if(!a||!(Math.abs(c.conso)>0.0001))return;
    const b=buy.get(id), pu=b&&Math.abs(b.q)>0.0001?b.v/b.q:(+a.prixAchat||0);
    rows.push({a,conso:c.conso,pu,cost:c.conso*pu,units:c.conso*(+a.rendement||0),t:tarifOf(a.tarif),four:b?[...b.f].join(", "):""});
  });
  const stockOnly=[...buy.entries()].filter(([id,b])=>b.q>0.0001&&!per.has(id)).length;
  return {rows,stockOnly};
}
function renderBuvette(){
  const evs=bvEvents(); if(FICHE&&!evs.includes(FICHE))evs.unshift(FICHE);
  if(!bvEv||!evs.includes(bvEv))bvEv=evs[0]||null;
  $("bvSel").innerHTML=evs.length?evs.map(n=>`<option ${n===bvEv?"selected":""}>${esc(n)}</option>`).join(""):`<option value="">Aucun achat rattaché à un événement</option>`;
  renderGrille(); renderPrixAchat();
  if(!bvEv){$("bvTiles").innerHTML="";$("bvTable").innerHTML=`<tbody><tr><td class="muted">Importez les factures d'un événement (bouton « Importer des factures ») ou enregistrez des sorties de stock vers un événement.</td></tr></tbody>`;$("bvOther").innerHTML="";$("bvNote").textContent="";return;}
  const d=bvData(bvEv), cible=(+P().margeCible||65)/100, ws=canStock();
  const groups=new Map();
  for(const r of d.rows){if(!r.t)continue;const g=groups.get(r.t.id)||{t:r.t,cost:0,units:0,arts:[]};g.cost+=r.cost;g.units+=r.units;g.arts.push(r);groups.set(r.t.id,g);}
  const G=[...groups.values()].map(g=>Object.assign(g,{cu:g.units>0?g.cost/g.units:null,pot:g.units*prixPour(bvEv,g.t)})).sort((a,b)=>b.pot-a.pot||b.cost-a.cost);
  const cost=sumOf(G,g=>g.cost), pot=sumOf(G,g=>g.pot), ev=M.events.find(e=>e.name===bvEv), caisse=ev?(ev.recCat["Buvette & caisse"]||0):0;
  const taux=pot>0?caisse/pot:NaN;
  $("bvTiles").innerHTML=`
    <div class="tile"><h3>Coût des boissons</h3><div class="v">${fm(cost)}</div><div class="s">achats nets consommés, rattachés à la grille</div></div>
    <div class="tile acc"><h3>Recette potentielle</h3><div class="v">${fm(pot)}</div><div class="s">si tout est vendu au tarif · marge ${pot>0?pct(1-cost/pot):"n/a"}</div></div>
    <div class="tile"><h3>Recette buvette au cahier</h3><div class="v">${fm(caisse)}</div><div class="s">${caisse?`${pct(taux)} de la recette potentielle`:"poste « Buvette & caisse »"}</div></div>
    <div class="tile ${caisse?tone(caisse-cost):""}"><h3>Marge brute réelle</h3><div class="v ${caisse?cls(caisse-cost):""}">${caisse?sg(caisse-cost):"·"}</div><div class="s">recette au cahier − coût des boissons</div></div>`;
  $("bvNote").textContent=(caisse&&taux<0.9?`La caisse représente ${pct(taux)} de la recette potentielle : l'écart vient des invendus restés en stock, des verres offerts (bénévoles, musiciens), des pichets vendus moins cher que les verres, des pertes à la tireuse ou d'erreurs de caisse. `:"")+(d.stockOnly?`${d.stockOnly} article(s) achetés pour cet événement sont restés en stock (pas de sortie) et ne sont pas comptés. `:"")+"La caisse peut aussi inclure d'autres ventes que la buvette.";
  const nc=ws?11:10;
  $("bvTable").innerHTML=`<thead><tr><th>Produit vendu</th><th>Articles achetés</th><th class="r">Unités</th><th class="r">Coût</th><th class="r">Coût unitaire</th><th class="r">Prix</th><th class="r">Marge unitaire</th><th class="r">Taux de marge</th><th class="r">Prix pour ${pct(cible)}</th><th class="r">Recette potentielle</th>${ws?"<th></th>":""}</tr></thead><tbody>${G.length?FAMILLES.map(f=>{
    const gs=G.filter(g=>(g.t.famille||"Autre")===f); if(!gs.length)return "";
    return `<tr class="grp"><td colspan="${nc}">${esc(f)}</td></tr>`+gs.map(g=>{
      const pv=prixPour(bvEv,g.t), own=prixEvOf(bvEv)[g.t.id]!=null, w2=canWrite(), m=g.cu!=null?pv-g.cu:null, tx=m!=null&&pv>0?m/pv:null, conseil=g.cu!=null?g.cu/(1-cible):null;
      return `<tr><td><b>${esc(g.t.nom)}</b></td><td class="small">${g.arts.map(r=>`${esc(r.a.nom)} <span class="muted">(${qfmt(r.conso)} ${esc(r.a.unite||"")} × ${qfmt(+r.a.rendement||0)})</span>`).join("<br>")}</td><td class="r num">${qfmt(Math.round(g.units))}</td><td class="r num">${fm(g.cost)}</td><td class="r num"><b>${g.cu!=null?fm(g.cu):"·"}</b></td><td class="r num">${w2?`<input type="text" inputmode="decimal" class="pxin ${own?"own":""}" data-pxev="${esc(g.t.id)}" value="${esc(dec(pv))}" aria-label="Prix pratiqué pour ${esc(g.t.nom)}">`:fm(pv)}${own&&Math.abs(pv-(+g.t.prix||0))>0.005?`<div class="small muted">grille ${fm(+g.t.prix||0)}</div>`:""}</td><td class="r num ${m!=null?cls(m):""}">${m!=null?fm(m):"·"}</td><td class="r">${tx!=null?`<span class="pill ${tx>=cible?"good":tx>=cible-0.15?"warn":"bad"}">${pct(tx)}</span>`:"·"}</td><td class="r num ${conseil!=null&&conseil>pv+0.005?"neg":""}">${conseil!=null?fm(Math.ceil(conseil*10)/10):"·"}</td><td class="r num">${fm(g.pot)}</td>${ws?`<td>${g.arts.map(r=>`<button type="button" class="mini" data-arted="${esc(r.a.id)}" title="${esc(r.a.nom)}">Modifier</button>`).slice(0,1).join("")}</td>`:""}</tr>`;
    }).join("");
  }).join("")+`<tr class="total"><td colspan="3">Total</td><td class="r num">${fm(cost)}</td><td colspan="5"></td><td class="r num">${fm(pot)}</td>${ws?"<td></td>":""}</tr>`:`<tr><td colspan="${nc}" class="muted">Aucun article consommé n'est rattaché à la grille de prix : indiquez « Vendu comme » dans la fiche des articles.</td></tr>`}</tbody>`;
  const other=d.rows.filter(r=>!r.t).sort((a,b)=>b.cost-a.cost);
  $("bvOther").innerHTML=other.length?`<thead><tr><th>Article</th><th class="r">Quantité</th><th class="r">Coût</th><th>Note</th>${ws?"<th></th>":""}</tr></thead><tbody>${other.map(r=>`<tr><td>${esc(r.a.nom)}</td><td class="r num">${qfmt(r.conso)} <span class="small muted">${esc(r.a.unite||"")}</span></td><td class="r num">${fm(r.cost)}</td><td class="small muted">${esc(r.a.note||"")}</td>${ws?`<td><button type="button" class="mini" data-arted="${esc(r.a.id)}">Rattacher</button></td>`:""}</tr>`).join("")}<tr class="total"><td>Total</td><td></td><td class="r num">${fm(sumOf(other,r=>r.cost))}</td><td></td>${ws?"<td></td>":""}</tr></tbody>`:`<tbody><tr><td class="muted">Tous les achats consommés sont rattachés à la grille.</td></tr></tbody>`;
}
function renderPrixAchat(){
  // prix d'achat moyen de chaque article, par événement et par fournisseur
  const d0={}; for(const m of S.mouvements){if(m.type!=="entree"||!m.evenement)continue;const e=eventKey(m.evenement).parent;if(!d0[e]||String(m.date)<d0[e])d0[e]=String(m.date);}
  const evs=bvEvents().slice().sort((a,b)=>(d0[a]||"9").localeCompare(d0[b]||"9")), A=new Map(S.articles.map(a=>[a.id,a])), map=new Map();
  for(const m of S.mouvements){
    if(m.type!=="entree"||!m.evenement||!(+m.pu>0))continue;
    const e=eventKey(m.evenement).parent, k=m.article, x=map.get(k)||{};
    const c=x[e]||{q:0,v:0,f:new Set()}; c.q+=+m.qte||0; c.v+=(+m.qte||0)*(+m.pu); if(m.fournisseur)c.f.add(m.fournisseur); x[e]=c; map.set(k,x);
  }
  const rows=[...map.entries()].map(([id,x])=>({a:A.get(id),x})).filter(r=>r.a).sort((a,b)=>artSort(a.a,b.a));
  $("bvPrix").innerHTML=rows.length?`<thead><tr><th>Article</th>${evs.map(e=>`<th class="r">${esc(e)}</th>`).join("")}<th class="r">Évolution</th></tr></thead><tbody>${rows.map(r=>{
    const vals=evs.map(e=>r.x[e]&&r.x[e].q>0?r.x[e].v/r.x[e].q:null), known=vals.filter(v=>v!=null);
    const ev=known.length>1?known[known.length-1]/known[known.length-2]-1:null;
    return `<tr><td><button type="button" class="link" data-arted="${esc(r.a.id)}">${esc(r.a.nom)}</button> <span class="small muted">${esc(r.a.unite||"")}</span></td>${evs.map((e,i)=>`<td class="r num">${vals[i]!=null?fm(vals[i]):"·"}${r.x[e]&&r.x[e].f.size?`<div class="small muted">${esc([...r.x[e].f].join(", "))}</div>`:""}</td>`).join("")}<td class="r">${ev!=null?`<span class="pill ${ev>0.03?"bad":ev<-0.03?"good":"neutral"}">${ev>0?"+":""}${(ev*100).toFixed(0)} %</span>`:"·"}</td></tr>`;
  }).join("")}</tbody>`:`<tbody><tr><td class="muted">Aucun achat avec prix.</td></tr></tbody>`;
}
function renderGrille(){
  if(!TG)TG=tarifs().map(t=>Object.assign({},t));
  const w=canWrite();
  $("tgCible").value=String(+P().margeCible||65); $("tgCible").disabled=!w;
  $("tgTable").innerHTML=`<thead><tr><th>Produit vendu</th><th>Famille</th><th class="r">Prix (€)</th>${w?"<th></th>":""}</tr></thead><tbody>${TG.map((t,i)=>w?`<tr><td><input type="text" data-tg="${i}" data-tk="nom" value="${esc(t.nom)}" aria-label="Produit" style="width:100%;min-width:220px"></td><td><select data-tg="${i}" data-tk="famille" aria-label="Famille">${FAMILLES.map(f=>`<option ${f===(t.famille||"Autre")?"selected":""}>${esc(f)}</option>`).join("")}</select></td><td class="r"><input type="text" inputmode="decimal" data-tg="${i}" data-tk="prix" value="${esc(dec(t.prix))}" aria-label="Prix" style="width:90px;text-align:right"></td><td><button type="button" class="mini danger" data-tgdel="${i}">Retirer</button></td></tr>`:`<tr><td>${esc(t.nom)}</td><td class="small">${esc(t.famille||"")}</td><td class="r num">${fm(+t.prix||0)}</td></tr>`).join("")}</tbody>`;
}
$("bvSel").addEventListener("change",e=>{bvEv=e.target.value;renderBuvette();});
$("bvPurge").onclick=async()=>{
  if(!bvEv)return;
  const ms=S.mouvements.filter(m=>m.facture&&m.evenement&&eventKey(m.evenement).parent===bvEv);
  if(!ms.length){flash(`Aucun achat importé pour ${bvEv}.`,true);return;}
  const fs=[...new Set(ms.map(m=>(m.fournisseur?m.fournisseur+" ":"")+m.facture))];
  if(!await ask(`Retirer les achats importés de ${bvEv} ?\n\n${ms.length} mouvement(s) de stock, factures : ${fs.join(", ")}.\n\nLes opérations du cahier ne sont pas touchées. Vous pourrez réimporter le fichier ensuite.`,"Retirer"))return;
  await run(store.commit(ms.map(m=>({t:"delete",col:"mouvements",id:m.id})),{action:"Stock",texte:`${bvEv} : ${ms.length} mouvement(s) d'achats importés retirés (${fs.join(", ")})`}),"Achats retirés.");
};
$("bvTable").addEventListener("change",async e=>{
  const t=e.target; if(!t.dataset.pxev||!bvEv)return;
  const tf=tarifOf(t.dataset.pxev); if(!tf)return;
  const raw=t.value.trim(), v=raw===""?null:round2(parseNum(raw));
  const same=v==null||Math.abs(v-(+tf.prix||0))<0.005;
  await savePrixEv(bvEv,{[tf.id]:same?null:v},`${bvEv} : prix pratiqué « ${tf.nom} » ${same?"ramené à la grille ("+fm(+tf.prix||0)+")":fm(v)}`);
});
$("tgTable").addEventListener("input",e=>{const t=e.target,i=t.dataset.tg;if(i==null)return;TG[+i][t.dataset.tk]=t.dataset.tk==="prix"?parseNum(t.value):t.value;});
$("tgTable").addEventListener("change",e=>{const t=e.target,i=t.dataset.tg;if(i==null)return;TG[+i][t.dataset.tk]=t.dataset.tk==="prix"?parseNum(t.value):t.value;});
$("tgAdd").onclick=()=>{TG.push({id:"t"+Date.now().toString(36),nom:"",famille:"Softs",prix:2});renderGrille();};
$("tgReset").onclick=()=>{TG=null;renderBuvette();};
$("tgSave").onclick=async()=>{
  const list=TG.filter(t=>String(t.nom).trim()).map(t=>({id:t.id,nom:String(t.nom).trim(),famille:t.famille||"Autre",prix:round2(+t.prix||0)}));
  const cible=Math.min(95,Math.max(0,parseNum($("tgCible").value)||65));
  if(await run(store.commit([{t:"merge",col:"parametres",id:"general",data:{tarifs:list,margeCible:cible}}],{action:"Réglages",texte:`Grille de prix de la buvette : ${list.length} produits, marge visée ${cible} %`}),"Grille de prix enregistrée.")){TG=null;}
};

/* ---------- import des factures ---------- */
let BVI=null;
const BV_HEAD=["Date","Fournisseur","Facture","Événement","Article","Catégorie","Unité","Quantité","Prix unitaire TTC","Vendu comme","Unités vendues par article","Note","Prix de vente pratiqué"];
$("bvTpl").onclick=()=>{
  if(typeof XLSX==="undefined"){flash("La bibliothèque Excel n'a pas pu se charger.",true);return;}
  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.aoa_to_sheet([BV_HEAD,["24/07/2026","ABD","26008431","FETE 2027","Bière blonde fût 30 L","Boissons","fût",40,110.51,"Bière pression – verre",120,"une ligne négative = fût rendu"],["24/07/2026","Super U","68194","FETE 2027","Sangria 1,5 L","Boissons","bouteille",50,2.95,"Sangria – verre",6,""]]);
  ws["!cols"]=BV_HEAD.map((h,i)=>({wch:[11,14,12,12,34,12,10,9,14,32,12,30,14][i]}));
  XLSX.utils.book_append_sheet(wb,ws,"Achats");
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["Vendu comme (copier exactement)","Famille","Prix"],...tarifs().map(t=>[t.nom,t.famille,+t.prix])]),"Grille buvette");
  download(new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),"Modele_import_factures_buvette.xlsx");
};
$("bvFile").addEventListener("change",async e=>{
  const f=e.target.files[0]; e.target.value=""; if(!f)return;
  try{
    const rows=await readTable(f);
    let h=-1; for(let i=0;i<Math.min(rows.length,15);i++){const r=(rows[i]||[]).map(strip);if(r.includes("article")&&r.some(c=>/^quantit/.test(c))){h=i;break;}}
    if(h<0)throw new Error("Colonnes « Article » et « Quantité » introuvables : partez du modèle d'import.");
    const H=rows[h].map(strip), col=re=>H.findIndex(c=>re.test(c));
    const c={d:col(/^date/),f:col(/fournisseur/),fa:col(/facture/),e:col(/evenement/),a:col(/^article/),cat:col(/categ/),u:col(/^unite$/),q:col(/^quantit/),pu:col(/prix/),t:col(/vendu comme/),r:col(/unites vendues/),n:col(/^note/),pv:col(/prix de vente/)};
    const g=(r,i)=>i>=0&&r[i]!=null?String(r[i]).trim():"";
    const items=rows.slice(h+1).filter(r=>r&&g(r,c.a)&&g(r,c.q)!=="").map(r=>({date:parseDate(r[c.d])||today(),four:g(r,c.f),fac:g(r,c.fa),evt:normEv(g(r,c.e)),art:g(r,c.a),cat:g(r,c.cat),un:g(r,c.u),q:parseNum(r[c.q]),pu:round2(parseNum(r[c.pu])*10000)/10000,tar:g(r,c.t),rend:g(r,c.r),note:g(r,c.n),pv:c.pv>=0&&g(r,c.pv)!==""?round2(parseNum(r[c.pv])):null})).filter(x=>x.q);
    if(!items.length)throw new Error("Aucune ligne d'achat trouvée.");
    // factures déjà importées pour le même événement : on propose de les remplacer
    const fk=(e,fa)=>strip(eventKey(e||"").parent)+"|"+strip(fa);
    const keys=new Set(items.filter(x=>x.fac&&x.evt).map(x=>fk(x.evt,x.fac)));
    const dup=S.mouvements.filter(m=>m.facture&&m.evenement&&keys.has(fk(m.evenement,m.facture)));
    BVI={name:f.name,items,dup};
    const nf=new Set(dup.map(m=>m.facture)).size;
    $("bviDup").hidden=!dup.length;
    $("bviDup").innerHTML=dup.length?`<label><input type="checkbox" id="bviRepl" checked> <b>Remplacer l'import précédent</b> : ${nf} facture(s) de ce fichier sont déjà importées (${dup.length} mouvement(s) de stock). Décochez seulement pour les ajouter une seconde fois.</label>`:"";
    const evs=[...new Set(items.map(x=>x.evt).filter(Boolean))], noEv=items.filter(x=>!x.evt).length;
    const unknownT=[...new Set(items.filter(x=>x.tar&&!tarifs().some(t=>t.id===x.tar||strip(t.nom)===strip(x.tar))).map(x=>x.tar))];
    const tot=sumOf(items,x=>x.q*x.pu);
    $("bviInfo").innerHTML=`<b>${esc(f.name)}</b> : ${items.length} ligne(s), ${new Set(items.map(x=>strip(x.art))).size} article(s), total ${fm(tot)}${evs.length?` · ${esc(evs.join(", "))}`:""}.`
      +(noEv?`<br><span class="neg">${noEv} ligne(s) sans événement : elles entreront dans le stock.</span>`:"")
      +(unknownT.length?`<br><span class="neg">« Vendu comme » inconnu dans la grille : ${esc(unknownT.join(", "))}. Ces articles seront « non vendus » jusqu'à correction.</span>`:"");
    document.querySelector("input[name=bviMode][value=conso]").checked=true;
    $("dlgBV").showModal();
  }catch(err){flash(err.message||"Fichier illisible.",true);}
});
$("fBV").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const X=BVI; if(!X)return;
  const conso=document.querySelector("input[name=bviMode]:checked").value==="conso";
  const ops=[], arts=new Map(S.articles.map(a=>[strip(a.nom),Object.assign({},a)])), touched=new Set(); let o=Date.now();
  const repl=X.dup&&X.dup.length&&$("bviRepl")&&$("bviRepl").checked;
  if(repl)for(const m of X.dup)ops.push({t:"delete",col:"mouvements",id:m.id});
  for(const x of X.items){
    const k=strip(x.art); let a=arts.get(k);
    if(!a){a={id:store.newId("articles"),nom:x.art,categorie:"Autre",unite:"",seuil:0,prixAchat:0,prixVente:0,lieu:"",note:"",actif:true,tarif:"",rendement:0};arts.set(k,a);}
    const t=x.tar?tarifs().find(t=>t.id===x.tar||strip(t.nom)===strip(x.tar)):null;
    if(x.cat)a.categorie=CATS.find(c=>strip(c)===strip(x.cat))||a.categorie||"Autre";
    if(x.un)a.unite=x.un; if(x.tar)a.tarif=t?t.id:""; if(x.rend!=="")a.rendement=parseNum(x.rend); if(x.q>0&&x.pu>0)a.prixAchat=x.pu; if(x.note&&!a.note)a.note=x.note;
    touched.add(k);
    const base={date:x.date,article:a.id,articleNom:a.nom,pu:x.pu,fournisseur:x.four,facture:x.fac,note:[x.fac?"Facture "+x.fac:"",x.note].filter(Boolean).join(" · "),ecart:null,par:S.user.nom};
    const q=Math.abs(x.q), evt=x.evt||"";
    const mv=(type,ev2)=>ops.push({t:"set",col:"mouvements",id:store.newId("mouvements"),data:Object.assign({},base,{type,qte:q,evenement:ev2,ordre:o++})});
    if(x.q>0){mv("entree",evt);if(conso&&evt)mv("sortie",evt);}
    else{if(conso&&evt)mv("retour",evt);mv("retfour",evt);}
  }
  for(const k of touched){const a=arts.get(k);const {id,...data}=a;ops.unshift({t:"set",col:"articles",id,data:{nom:data.nom,categorie:data.categorie,unite:data.unite||"",seuil:+data.seuil||0,prixAchat:+data.prixAchat||0,prixVente:+data.prixVente||0,lieu:data.lieu||"",note:data.note||"",actif:data.actif!==false,tarif:data.tarif||"",rendement:+data.rendement||0,fournisseur:data.fournisseur||"",colisage:+data.colisage||0}});}
  const px={};
  for(const x of X.items){if(x.pv==null||!x.evt||!x.tar)continue;const t=tarifs().find(t=>t.id===x.tar||strip(t.nom)===strip(x.tar));if(!t||Math.abs(x.pv-(+t.prix||0))<0.005)continue;(px[x.evt]=px[x.evt]||{})[t.id]=x.pv;}
  if(Object.keys(px).length){const all=JSON.parse(JSON.stringify(P().prixEv||{}));for(const [e,o] of Object.entries(px))all[e]=Object.assign({},all[e]||{},o);ops.push({t:"merge",col:"parametres",id:"general",data:{prixEv:all}});}
  if(await run(store.commit(ops,{action:"Stock",texte:`${X.name} : ${X.items.length} lignes de factures importées${conso?" (consommées pendant l'événement)":" (entrées en stock)"}${repl?`, remplaçant ${X.dup.length} mouvement(s) de l'import précédent`:""}`}),`${X.items.length} ligne(s) importée(s)${repl?", l'import précédent est remplacé":""}.`)){
    $("dlgBV").close(); const e1=X.items.find(x=>x.evt); if(e1){bvEv=e1.evt;} BVI=null;
  }
});

/* ================= accueil ================= */
let HTODO_ALL=false;
document.addEventListener("click",e=>{if(e.target.closest("#hTodoAll")){HTODO_ALL=!HTODO_ALL;renderAccueil();}});
function renderSpot(){
  const t=today(), d30=new Date(Date.now()-30*864e5).toISOString().slice(0,10), C=[];
  const past=evList().filter(x=>x.managed&&x.managed.debut&&!dateSuspecte(x)&&(x.managed.fin||x.managed.debut)<t&&(x.managed.fin||x.managed.debut)>=d30)
    .sort((a,b)=>(b.managed.fin||b.managed.debut).localeCompare(a.managed.fin||a.managed.debut));
  const pc=past.find(x=>!cloStatus(x.name).done);
  if(pc){const st=cloStatus(pc.name);C.push(`<button type="button" class="cl" data-ev="${esc(pc.name)}"><span><span class="pill warn">À clôturer · ${st.n} sur ${st.items.length}</span><br><b>${esc(pc.name)}</b><br><span class="small muted">${fdate(pc.managed.debut)} · ${esc(st.items.filter(i=>!i.ok).map(i=>i.t.toLowerCase()).join(", "))}</span></span><span class="go">Clôturer</span></button>`);}
  const nx=evList().filter(x=>x.managed&&x.managed.debut&&(x.managed.fin||x.managed.debut)>=t&&!dateSuspecte(x)).sort((a,b)=>a.managed.debut.localeCompare(b.managed.debut))[0];
  if(nx){const j=Math.round((Date.parse(nx.managed.debut)-Date.parse(t))/864e5);
    C.push(`<button type="button" data-ev="${esc(nx.name)}"><span><span class="pill neutral">${j>0?"Dans "+j+" jour"+(j>1?"s":""):"Aujourd'hui"}</span><br><b>${esc(nx.name)}</b><br><span class="small muted">${fdate(nx.managed.debut)} · budget, réservations, courses</span></span><span class="go">Préparer</span></button>`);}
  $("hSpot").innerHTML=C.join(""); $("hSpot").hidden=!C.length; $("hNext").hidden=true;
}
function renderAccueil(){
  const cc=sumOf(M.lines.filter(l=>l.acc==="CC"),l=>l.rec-l.dep), la=sumOf(M.lines.filter(l=>l.acc==="LA"),l=>l.rec-l.dep);
  const y=+today().slice(0,4), evY=M.events.filter(e=>e.year===y&&!e.upcoming), resY=sumOf(evY,e=>e.res);
  const up=M.events.filter(e=>e.upcoming), acompte=sumOf(up,e=>e.rec-e.dep);
  renderHero(cc,la);
  $("hTiles").innerHTML=`
    <div class="tile"><h3>Bilan des événements ${y}</h3><div class="v ${cls(resY)}">${sg(resY)}</div><div class="s">${evY.length} événement(s) passé(s)</div></div>
    <div class="tile"><h3>Déjà engagé pour la suite</h3><div class="v ${cls(acompte)}">${sg(acompte)}</div><div class="s">${up.length?"déjà au cahier pour "+up.map(e=>e.name).join(", "):"aucun événement à venir"}</div></div>`;
  // À faire
  const T=[], w=canWrite(), add=(n,txt,href,lvl,btn)=>T.push(`<li><span class="pill ${lvl||"warn"}">${n}</span><span class="tx">${txt}</span>${btn||`<a href="${href}" class="btn mini">Voir</a>`}</li>`);
  if(isAdmin()&&S.demandes.length)add(S.demandes.length,`demande(s) d'accès à valider : ${S.demandes.map(d=>esc(d.nom||d.email)).join(", ")}`,"#reglages","bad",`<a href="#reglages" class="btn mini primary">Valider</a>`);
  if(w){const p=recPending(); if(p.length)add(p.length,`opération(s) régulière(s) à créer (${esc(p.slice(0,2).map(x=>x.r.designation).join(", "))}${p.length>2?"…":""})`,"",null,`<button type="button" class="mini primary" data-gen="1">Créer</button>`);}
  const lim=new Date(Date.now()-30*864e5).toISOString().slice(0,10), np=M.lines.filter(l=>l.acc==="CC"&&!l.pointe&&l.iso&&l.iso<lim);
  if(np.length)add(np.length,`opération(s) pas encore vue(s) en banque depuis plus de 30 jours (${fm(sumOf(np,l=>l.rec-l.dep))})`,"#rapprochement");
  for(const e of M.events){const c=caisseOf(e.name);if(c.sessions.length&&c.reste>0.005)add(fm(c.reste),`à déposer en banque pour ${esc(e.name)}`,ficheHash(e.name,"caisse"),"bad");}
  const ay=aYear||y, rel=S.annonceurs.filter(a=>{const c=(a.encarts||{})[ay];return c&&(c.statut==="relancer"||c.statut==="promis");});
  if(rel.length)add(rel.length,`encart(s) ${ay} à relancer ou promis (${fm(sumOf(rel,a=>+a.encarts[ay].montant||0))})`,"#encarts");
  if(S.articles.length){const st=stockState(), al=S.articles.filter(a=>a.actif!==false&&(+a.seuil>0&&st.get(a.id).qty<+a.seuil));if(al.length)add(al.length,"article(s) sous le seuil d'alerte, à racheter","#stock");}
  if(S.previsions.length){const pj=projection(), bl=pj.rows.find(x=>x.solde<pj.seuil);if(bl)add("!",`trésorerie prévue sous ${fm0(pj.seuil)} en ${esc(monthLabel(bl.ym))} (${fm0(bl.solde)})`,"#tresorerie","bad");}
  for(const x of evList().filter(x=>isOpen(x)&&!evPerma(x.name))){if(!pvLines(x.name).length&&!S.budgets.some(b=>eventKey(b.evenement).parent===x.name))add("—",`${esc(x.name)} n'a pas encore de budget`,ficheHash(x.name,"budget"),"neutral");}
  if(w){const t=today(), lim14=new Date(Date.now()+14*864e5).toISOString().slice(0,10);
    for(const x of evList().filter(x=>x.managed&&x.managed.debut&&x.managed.debut>=t&&x.managed.debut<=lim14&&!dateSuspecte(x)))
      if(!caisseOf(x.name).fonds)add("€",`fond de caisse à préparer pour ${esc(x.name)} (le ${fdate(x.managed.debut)})`,"",null,`<button type="button" class="mini primary" data-fond="${esc(x.name)}">Préparer</button>`);}
  const nd=evList().filter(x=>x.managed&&!evPerma(x.name)&&(!x.managed.debut||dateSuspecte(x)));
  if(nd.length)add(nd.length,`événement(s) sans date ou avec une date à vérifier (${esc(nd.slice(0,3).map(x=>x.name).join(", "))}${nd.length>3?"…":""})`,"#evenements","warn");
  const dv=M.lines.filter(l=>!l.iso||l.cat==="Divers").length;
  if(dv)add(dv,"opération(s) sans date ou classée(s) « Divers » à vérifier","#controles","neutral");
  const TV=HTODO_ALL?T:T.slice(0,5);
  $("hTodo").innerHTML=(TV.join("")||`<li class="muted">Rien à faire : tout est à jour.</li>`)+(T.length>5?`<li><button type="button" class="link small" id="hTodoAll">${HTODO_ALL?"Afficher moins":`Voir les ${T.length} points`}</button></li>`:"");
  renderSpot();
  $("hTodoN").textContent=T.length?T.length+" point(s)":"";
  // événements en cours
  const open=evList().filter(x=>isOpen(x)||(x.ev&&x.ev.upcoming)).sort((a,b)=>evSortKey(a).localeCompare(evSortKey(b)));
  $("hEvents").innerHTML=open.length?`<div class="evl">${open.map(x=>{
    const e=x.ev, L=pvLines(x.name), bg=S.budgets.find(b=>eventKey(b.evenement).parent===x.name);
    const prev=L.length?sumOf(L,l=>(l.sens==="rec"?1:-1)*(+l.montant||0)):bg?bg.recettes-bg.depenses:null, d=x.managed&&x.managed.debut;
    return `<button type="button" data-ev="${esc(x.name)}"><span><b>${esc(x.name)}</b><span class="small muted">${d?fdate(d):"date à fixer"}${e?` · ${e.lines.length} opération(s)`:""}${(()=>{const t=resaTot(resaOf(x.name));return t.ad+t.en?` · ${qfmt(t.ad+t.en)} repas réservés`:"";})()}</span></span><span class="r"><b class="num ${e?cls(e.res):""}">${e?sg(e.res):"—"}</b><span class="small muted">${prev!=null?"prévu "+sg(prev):"pas de budget"}</span></span></button>`;}).join("")}</div>`
    :`<p class="muted" style="margin:0">Aucun événement en cours.</p>${w?`<div class="row"><button type="button" class="primary" data-newev="1">+ Créer un événement</button></div>`:""}`;
  const last=M.lines.filter(l=>l.iso).slice(-8).reverse();
  $("hLast").innerHTML=`<tbody>${last.map(l=>`<tr${w?` class="clk" data-edit="${esc(l.id)}"`:""}><td class="num small">${fdate(l.iso)}</td><td>${esc(l.des)}<div class="small muted">${esc(l.evt.trim())}${l.acc==="LA"?" · Livret A":""}</div></td><td class="small muted">${esc(l.cat)}</td><td class="r num ${l.rec?"pos":"neg"}">${l.rec?"+"+fm(l.rec):"−"+fm(l.dep)}</td><td class="small">${l.pointe?`<span class="pill good">Vérifié</span>`:""}</td></tr>`).join("")||`<tr><td class="muted">Aucune opération.</td></tr>`}</tbody>`;
}

/* ---------- v19.2 : fiche en 3 temps ---------- */
function cloStatus(name){
  const e=M.events.find(x=>x.name===name), ls=e?e.lines:[], x=evList().find(y=>y.name===name), m=x&&x.managed, d0=(m&&m.debut)||"";
  const recs=ls.filter(l=>l.rec>0&&!l.fdc), deps=ls.filter(l=>l.dep>0&&!l.fdc);
  const sansPj=deps.filter(l=>{const o=S.ecr.find(z=>z.id===l.id);return !(o&&((o.pieces&&o.pieces.length)||o.sansJustif));});
  const cpt=S.mouvements.some(z=>z.evenement&&eventKey(z.evenement).parent===name&&(z.type==="sortie"||z.type==="retour")&&(!d0||String(z.date||"")>=d0));
  const c=caisseOf(name), caisse=c.fonds>0||c.sessions.length>0, dep=!caisse||c.reste<=0.005;
  const items=[
    {k:"rec",t:"Saisir les recettes de l'événement",d:recs.length?`${fm(sumOf(recs,l=>l.rec))} de recettes saisies`:"repas, entrées, buvette : espèces, cartes, HelloAsso",ok:recs.length>0,b:"Saisir une recette"},
    {k:"pj",t:"Joindre les justificatifs",d:!deps.length?"aucune dépense saisie":sansPj.length?`${sansPj.length} dépense(s) sur ${deps.length} sans facture ni ticket`:`les ${deps.length} dépenses ont leur justificatif`,ok:deps.length>0&&!sansPj.length,b:"Voir les dépenses"},
    {k:"stk",t:"Compter le stock",d:cpt?"comptage enregistré":"même partiel, ou la liste de ce qui a été rapporté : la consommation sera estimée",ok:cpt,b:"Compter"},
    {k:"dep",t:"Déposer les espèces en banque",d:!caisse?"pas de caisse en espèces pour cet événement":dep?"espèces déposées":`${fm(c.reste)} à déposer`,ok:dep,b:"Caisse et dépôt"}];
  return {items,n:items.filter(i=>i.ok).length,done:items.every(i=>i.ok)};
}
function renderCloturer(name){
  const st=cloStatus(name), w=canWrite();
  $("cloN").innerHTML=st.done?`<span class="pill good">Clôturé</span>`:`<span class="pill warn">${st.n} sur ${st.items.length}</span>`;
  $("cloList").innerHTML=st.items.map(i=>`<div class="cloi ${i.ok?"ok":""}"><span class="ck" aria-hidden="true">${i.ok?"✓":""}</span><span class="tx"><b>${i.t}</b><span class="small muted">${esc(i.d)}</span></span>${w||i.k==="pj"?`<button type="button" class="${!i.ok&&i.k==="stk"?"primary":""}" data-clo="${i.k}">${i.b}</button>`:""}</div>`).join("");
}
document.addEventListener("click",e=>{
  const t=e.target.closest("[data-clo]"); if(!t||!FICHE)return; const n=FICHE, k=t.dataset.clo;
  if(k==="rec"){const x=evList().find(y=>y.name===n), d=(x&&x.managed&&x.managed.debut)||today();
    openEcriture(null,{evenement:n,date:d<=today()?d:today(),compte:"CC",type:"Espece",poste:""});
    $("eRec").checked=true; $("eRec").dispatchEvent(new Event("change",{bubbles:true}));}
  else if(k==="pj")location.hash=ficheHash(n,"ops");
  else if(k==="stk")openComptage(n);
  else if(k==="dep")location.hash=ficheHash(n,"caisse");
});
function renderPreparer(name){
  const w=canWrite(), L=pvLines(name), bg=S.budgets.find(b=>eventKey(b.evenement).parent===name);
  const pr=L.length?sumOf(L,l=>(l.sens==="rec"?1:-1)*(+l.montant||0)):bg?(+bg.recettes||0)-(+bg.depenses||0):null;
  const r=resaTot(resaOf(name)), rr=resaOf(name), c=caisseOf(name);
  let co=null; try{co=coPlan(name);}catch(err){}
  const buys=co?co.lines.filter(l=>l.buy>0):[], byF=new Map(); buys.forEach(l=>{const k=l.fk?l.fl:CO_NONE, g=byF.get(k)||{n:0,t:0};g.n++;g.t+=l.buy*l.pu;byF.set(k,g);});
  const card=(t,badge,body,links)=>`<div class="card plist"><div class="row between"><h2>${t}</h2>${badge}</div>${body}${links}</div>`;
  const pill=(ok,a,b)=>`<span class="pill ${ok?"good":"warn"}">${ok?a:b}</span>`;
  $("prepGrid").innerHTML=
    card("Budget",pill(pr!=null,"fait","à faire"),`<p class="muted" style="margin:0">${pr!=null?`Résultat prévu : <b>${sg(pr)}</b>`:"Pas encore de budget pour cet événement."}</p>`,`<a href="${ficheHash(name,"budget")}">${pr!=null?"Modifier le budget":"Préparer le budget"}</a>`)
   +card("Réservations",pill(r.ad+r.en>0,"en cours","aucune"),`<p style="margin:0"><b style="font-size:28px;font-family:var(--display)">${qfmt(r.ad+r.en)}</b> <span class="muted">repas réservés${r.ad+r.en?` (${qfmt(r.ad)} adultes, ${qfmt(r.en)} enfants)`:""}</span></p><p class="small muted" style="margin:0">${[rr.ha?"HelloAsso":"",rr.xl?"fichier Excel du Drive":""].filter(Boolean).join(" · ")||"HelloAsso et fichier Excel à relier"}</p>`,`<a href="${ficheHash(name,"resa")}">Réservations</a>`)
   +card("Courses",pill(!buys.length&&co&&co.lines.length,"rien à acheter",buys.length?"à faire":"à préparer"),`<p class="small muted" style="margin:0">${co&&co.R?`D'après ce qui a été ${esc(co.R.short)}, moins le stock connu.`:"Pas encore d'édition précédente avec des achats ou des sorties de stock."}</p>${[...byF].slice(0,4).map(([f,g])=>`<div class="row between small"><span>${esc(f)} · ${g.n} article(s)</span><b>${g.t?fm(g.t):""}</b></div>`).join("")}`,`<a href="${ficheHash(name,"courses")}">Voir la liste de courses</a>`)
   +card("Fond de caisse",pill(c.fonds>0,"sorti","la veille"),`<p class="small muted" style="margin:0">${c.fonds>0?`${fm(c.fonds)} retirés pour l'événement.`:"Retrait à la banque, puis répartition par caisse (repas, buvette)."}</p>`,w?`<button type="button" data-fond="${esc(name)}">${c.fonds>0?"Ajouter un fond de caisse":"Préparer le fond de caisse"}</button>`:"");
}
function renderPlus(){
  const n=isAdmin()?S.demandes.length:0; $("plDem").hidden=!n; $("plDem").textContent=n?n+" demande(s)":"";
  $("plReg").hidden=!isAdmin()&&!canWrite();
}

/* ================= création d'événement, fiche ================= */
function newEvent(prefill){
  openEventDialog(null,name=>openFiche(name,"budget"));
  if(prefill){$("vNom").value=prefill;const p=evList().find(x=>famOf(x.name)===famOf(prefill)&&yearOf(x.name)===yearOf(prefill)-1);
    if(p&&p.managed&&p.managed.sous)$("vSous").value=p.managed.sous.join(", ");}
}
$("evNew").onclick=()=>newEvent();
$("bNewEv").onclick=()=>newEvent();
$("bNewAnn").onclick=()=>openAnn(null);
$("bNewIn").onclick=()=>$("stIn").click();
$("bNewOut").onclick=()=>$("stOut").click();
$("bNewArt").onclick=()=>$("stNew").click();
$("bNewImp").onclick=()=>$("file").click();
document.addEventListener("click",e=>{
  let t;
  // ferme les menus déroulants ouverts quand on clique ailleurs ou sur une entrée
  document.querySelectorAll("details.menu[open]").forEach(d=>{if(!d.contains(e.target)||e.target.closest(".pop button,.pop a,.pop label"))d.open=false;});
  if(!e.target.closest(".gsearch"))$("gqRes").hidden=true;
  if((t=e.target.closest("[data-newev]"))){newEvent();return;}
  if((t=e.target.closest("[data-cs]"))){openComptage(t.dataset.cs);return;}
  if((t=e.target.closest("[data-fond]"))){openFond(t.dataset.fond||null);return;}
  if((t=e.target.closest("[data-fhedit]"))){openEventDialog(FICHE,n=>openFiche(n,document.body.dataset.tab));return;}
  if((t=e.target.closest("[data-fhnext]"))){newEvent(t.dataset.fhnext);return;}
  if((t=e.target.closest("[data-fhpres]"))){pType="event";pKey=FICHE;const r=document.querySelector('input[name=pType][value=event]');if(r)r.checked=true;go("presentation");return;}
  if((t=e.target.closest("[data-opv]"))){setOpView(t.dataset.opv);return;}
  if((t=e.target.closest("[data-go]"))){$("gqRes").hidden=true;$("gq").value="";const v=t.dataset.go;if(v.startsWith("edit:"))openEcriture(v.slice(5));else if(v.startsWith("ann:"))openAnn(v.slice(4));else if(v.startsWith("art:")){location.hash="stock";setTimeout(()=>{$("stQ").value=v.slice(4);$("stQ").dispatchEvent(new Event("input"));},0);}else location.hash=v;return;}
});

/* ================= opérations : vues rapides ================= */
let opView="all";
const OPV=[["all","Toutes"],["pj","Sans justificatif"],["ar","À régler"]];
// dépense sans facture ni ticket (hors virements internes, fonds de caisse, frais et prélèvements bancaires)
const sansPj=l=>l.dep>0&&!l.fdc&&l.kind!=="interne"&&!/pr[ée]l[eè]vement|frais|commission|cotisation carte/i.test(l.type+" "+l.des)&&!(()=>{const o=S.ecr.find(z=>z.id===l.id)||{};return (o.pieces||[]).length||o.sansJustif;})();
function setOpView(v){
  opView=v; $("q").value=""; for(const id of ["fEv","fCat","fAcc","fPt","fDu","fAu"])$(id).value="";
  renderLines();
}
function renderOpViews(){
  const adv=["fEv","fCat","fAcc","fPt","fDu","fAu"].filter(id=>$(id).value).length;
  const n={pj:M.lines.filter(sansPj).length,ar:arLots("").length};
  $("opViews").innerHTML=OPV.map(([k,l])=>`<button type="button" class="chip ${k===opView?"on":""}" data-opv="${k}">${l}${n[k]!=null?` · ${n[k]}`:""}</button>`).join("")+(opView==="custom"&&adv?`<span class="pill neutral">${adv} filtre(s)</span>`:"");
  $("fToggle").classList.toggle("on",!$("fAdv").hidden);
}
for(const id of ["fEv","fCat","fAcc","fPt","fDu","fAu"])$(id).addEventListener("change",()=>{opView="custom";renderOpViews();});
$("fToggle").onclick=()=>{$("fAdv").hidden=!$("fAdv").hidden;renderOpViews();};
$("fClear").onclick=()=>setOpView("all");

/* ================= recherche globale ================= */
let gqSel=0;
function gqItems(q){
  const s=strip(q); if(s.length<2)return [];
  const out=[], push=(grp,lab,sub,go)=>out.push({grp,lab,sub,go});
  for(const [k,r] of Object.entries(ROUTES))if(strip(r.title).includes(s))push("Pages",r.title,"",k);
  for(const n of allEventNames())if(strip(n).includes(s))push("Événements",n,"",ficheHash(n).slice(1));
  M.lines.filter(l=>strip(l.des+" "+l.com+" "+l.evt).includes(s)).slice(-8).reverse().forEach(l=>push("Opérations",l.des,`${fdate(l.iso)} · ${l.rec?"+"+fm(l.rec):"−"+fm(l.dep)}`,canWrite()?"edit:"+l.id:"operations"));
  S.articles.filter(a=>strip(a.nom).includes(s)).slice(0,5).forEach(a=>push("Articles",a.nom,a.categorie||"","art:"+a.nom));
  S.annonceurs.filter(a=>strip(a.nom+" "+(a.contact||"")).includes(s)).slice(0,5).forEach(a=>push("Annonceurs",a.nom,a.contact||"",canEnc()?"ann:"+a.id:"encarts"));
  return out.slice(0,24);
}
function renderGq(){
  const it=gqItems($("gq").value), box=$("gqRes");
  if(!$("gq").value.trim()){box.hidden=true;return;}
  gqSel=Math.min(gqSel,Math.max(0,it.length-1));
  let g="", h="";
  it.forEach((x,i)=>{if(x.grp!==g){g=x.grp;h+=`<div class="grp">${esc(g)}</div>`;}h+=`<button type="button" data-go="${esc(x.go)}" class="${i===gqSel?"hl":""}">${esc(x.lab)}${x.sub?`<span class="sub">${esc(x.sub)}</span>`:""}</button>`;});
  box.innerHTML=h||`<div class="grp">Aucun résultat</div>`+(strip($("gq").value).length>=2?`<button type="button" data-go="operations" id="gqAll">Chercher dans les opérations</button>`:"");
  box.hidden=false;
}
$("gq").addEventListener("input",()=>{gqSel=0;renderGq();});
$("gq").addEventListener("focus",renderGq);
$("gq").addEventListener("keydown",e=>{
  const bs=[...$("gqRes").querySelectorAll("button")];
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();gqSel=Math.max(0,Math.min(bs.length-1,gqSel+(e.key==="ArrowDown"?1:-1)));renderGq();}
  else if(e.key==="Enter"){e.preventDefault();const b=bs[gqSel];if(b){if(b.id==="gqAll"){const v=$("gq").value;location.hash="operations";setTimeout(()=>{$("q").value=v;opView="custom";renderLines();},0);$("gqRes").hidden=true;$("gq").value="";}else b.click();}}
  else if(e.key==="Escape"){$("gq").value="";$("gqRes").hidden=true;$("gq").blur();}
});
document.addEventListener("keydown",e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&!document.querySelector("dialog[open]")){e.preventDefault();$("gq").focus();$("gq").select();}
});
// fenêtres de saisie en panneau latéral
["dlgE","dlgT","dlgV","dlgA","dlgArt","dlgL","dlgU"].forEach(id=>{const d=$(id);if(d)d.classList.add("drawer");});

/* ================= v7 : confort d'utilisation (téléphone et clavier) ================= */
// message en bas d'écran, avec annulation possible
function flashUndo(text,fn){
  flash(text); const f=$("flash"), b=document.createElement("button");
  b.type="button"; b.className="mini"; b.textContent="Annuler";
  b.onclick=async()=>{f.hidden=true;await fn();}; f.appendChild(b);
}
// actions rapides (menu +, raccourcis de l'icône, clavier)
function quick(a){
  if(document.querySelector("dialog[open]"))document.querySelectorAll("dialog[open]").forEach(d=>d.close());
  const w=canWrite(), s=canStock();
  if((a==="depense"||a==="recette")&&w){openEcriture(null,lastEntry());if(a==="recette"){$("eRec").checked=true;eTouched.add("sens");eAuto();}}
  else if(a==="virement"&&w)$("bTransfer").click();
  else if(a==="evenement"&&w)newEvent();
  else if(a==="fond"&&w)openFond(FICHE||null);
  else if(a==="annonceur"&&w)openAnn(null);
  else if(a==="reception"&&s)$("stIn").click();
  else if(a==="sortie"&&s)$("stOut").click();
  else if(a==="inventaire"&&s)$("stInv").click();
  else if(a==="sauvegarde")$("xXlsx").click();
  else if(a==="releve"&&w){location.hash="rapprochement";}
  else if(a==="recherche"){$("gq").focus();}
}
// reprend compte, événement et type de la saisie précédente si elle date de moins de 30 minutes
function lastEntry(){
  try{const l=JSON.parse(localStorage.getItem("cahier-derniere-saisie")||"null");
    if(l&&Date.now()-l.at<30*6e4&&evList().some(x=>x.name===eventKey(l.evenement).parent&&isOpen(x)))return {compte:l.compte,evenement:l.evenement,type:l.type};}catch(e){}
  return null;
}
$("fE").addEventListener("submit",()=>{try{localStorage.setItem("cahier-derniere-saisie",JSON.stringify({at:Date.now(),compte:$("eAcc").value,evenement:$("eEvt").value,type:$("eType").value}));}catch(e){}},true);
$("bNew").onclick=()=>quick("depense");
$("fab").onclick=()=>quick("depense");
document.addEventListener("click",e=>{
  let t;
  if((t=e.target.closest("[data-quick]"))){const d=t.closest("dialog");if(d)d.close();quick(t.dataset.quick);return;}
  if((t=e.target.closest("[data-dset]"))){const d=new Date(Date.now()+(+t.dataset.dset)*864e5);$("eDate").value=new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);return;}
  if(e.target===e.target.closest("dialog.sheet"))e.target.close();
  // sur téléphone, toucher une ligne ouvre l'opération
  if(canWrite()&&matchMedia("(max-width:700px)").matches&&(t=e.target.closest("tr[data-row]"))&&!e.target.closest("input,a,button,label"))openEcriture(t.dataset.row);
});
document.addEventListener("dblclick",e=>{const t=e.target.closest("tr[data-row]");if(t&&canWrite()&&!e.target.closest("input,a,button,label"))openEcriture(t.dataset.row);});
// Ctrl+Entrée enregistre la fenêtre ouverte (Ctrl+Maj+Entrée : enregistrer et nouvelle)
document.addEventListener("keydown",e=>{
  const dlg=document.querySelector("dialog[open]"); if(!dlg)return;
  if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();if(dlg.id==="dlgE"&&e.shiftKey&&!$("eNext").hidden)$("eNext").click();else{const f=dlg.querySelector("form");if(f)f.requestSubmit();}}
});
// accueil : carte de trésorerie et prochain événement
function sparkPath(W,H){
  const ls=M.lines.filter(l=>l.iso).slice().sort((a,b)=>a.iso.localeCompare(b.iso)); if(ls.length<2)return "";
  const end=today(), d0=new Date(Date.now()-365*864e5).toISOString().slice(0,10); let bal=0,i=0; const pts=[];
  while(i<ls.length&&ls[i].iso<d0){bal+=ls[i].rec-ls[i].dep;i++;}
  pts.push([d0,bal]); for(;i<ls.length;i++){bal+=ls[i].rec-ls[i].dep;pts.push([ls[i].iso,bal]);} pts.push([end,bal]);
  const t=s=>Date.parse(s), x0=t(d0), x1=Math.max(t(end),t(pts[pts.length-1][0])), lo=Math.min(...pts.map(p=>p[1])), hi=Math.max(...pts.map(p=>p[1]));
  const X=s=>((t(s)-x0)/(x1-x0||1))*W, Y=v=>H-4-((v-lo)/(hi-lo||1))*(H-8);
  let d=""; pts.forEach((p,j)=>{d+=(j?"L":"M")+X(p[0]).toFixed(1)+" "+Y(p[1]).toFixed(1);if(j<pts.length-1)d+="L"+X(pts[j+1][0]).toFixed(1)+" "+Y(p[1]).toFixed(1);});
  return d;
}
function renderHero(cc,la){
  const w=canWrite(), s=canStock(), t=today(), d30=new Date(Date.now()-30*864e5).toISOString().slice(0,10);
  const delta=sumOf(M.lines.filter(l=>l.iso&&l.iso>d30),l=>l.rec-l.dep), sp=sparkPath(600,90);
  let sv=null; try{sv=localStorage.getItem("cahier-derniere-sauvegarde");}catch(e){}
  const old=!sv||(Date.now()-Date.parse(sv))>30*864e5;
  $("hero").innerHTML=`<div class="hero-main"><span class="hl">Disponible aujourd'hui</span><b class="num" id="heroNum">${fm(cc+la)}</b><span class="hd" id="heroYr"></span>
      <div class="hacc"><span>Compte courant<b class="num">${fm(cc)}</b></span><span>Livret A<b class="num">${fm(la)}</b></span></div></div>
    <div class="hchart" id="hchart"></div>`;
  const dy=heroChart(); $("heroYr").textContent=`${sg(delta)} sur 30 jours · ${sg(dy||0)} sur un an`;
  countUp($("heroNum"),cc+la);
  const qa=(k,l,ic)=>`<button type="button" data-quick="${k}"><span class="ic" aria-hidden="true">${ic}</span>${l}</button>`;
  $("hQuick").innerHTML=(w?qa("depense","Dépense","−")+qa("recette","Recette","+")+qa("virement","Virement","⇄")+qa("releve","Banque","✓"):"")+(s?qa("reception","Réception","↓")+qa("sortie","Sortie stock","↑"):"")+(w?`<button type="button" data-quick="sauvegarde" class="${old?"due":""}"><span class="ic" aria-hidden="true">⤓</span>Sauvegarde${old?`<i>${sv?"+30 j":"jamais"}</i>`:""}</button>`:"");
  $("hQuick").hidden=true; // remplacé par le bouton « + » (v19)
  // prochain événement
  const nx=evList().filter(x=>x.managed&&x.managed.debut&&(x.managed.fin||x.managed.debut)>=t&&!dateSuspecte(x)).sort((a,b)=>a.managed.debut.localeCompare(b.managed.debut))[0];
  if(nx){const j=Math.round((Date.parse(nx.managed.debut)-Date.parse(t))/864e5), L=pvLines(nx.name);
    $("hNext").hidden=false;
    $("hNext").innerHTML=`<button type="button" data-ev="${esc(nx.name)}"><span class="jj">${j>0?"J−"+j:"Jour J"}</span><span class="nx"><b>${esc(nx.name)}</b><span class="small">${fdate(nx.managed.debut)}${L.length?" · budget prêt":" · budget à préparer"}${caisseOf(nx.name).fonds?" · fond de caisse "+fm(caisseOf(nx.name).fonds):j<=14?" · fond de caisse à préparer":""}</span></span><span aria-hidden="true">›</span></button>`;
  } else $("hNext").hidden=true;
  $("hNext").hidden=true;
}

/* ================= v8 : thème et orbite des événements ================= */
function setTheme(t,init){
  document.documentElement.dataset.theme=t; if(!init)try{localStorage.setItem("cahier-theme",t);}catch(e){}
  document.querySelectorAll('meta[name="theme-color"]').forEach(m=>{m.removeAttribute("media");m.content=t==="nuit"?"#090d1c":"#f4f6f5";});
  document.querySelectorAll("[data-theme-toggle]").forEach(b=>{b.lastChild.textContent=t==="nuit"?"Thème clair":"Thème nuit";});
}
setTheme(document.documentElement.dataset.theme||"nuit",true);
document.addEventListener("click",e=>{if(e.target.closest("[data-theme-toggle]"))setTheme(document.documentElement.dataset.theme==="nuit"?"jour":"nuit");});
const calm=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
let heroShown=false;
function countUp(el,to){
  if(!el)return; if(heroShown||calm()){el.textContent=fm(to);return;}
  heroShown=true; const t0=performance.now(), D=1100;
  const step=t=>{const p=Math.min(1,(t-t0)/D), k=1-Math.pow(1-p,3);el.textContent=fm(to*k);if(p<1)requestAnimationFrame(step);};
  requestAnimationFrame(step);
}
let hRz=0; window.addEventListener("resize",()=>{clearTimeout(hRz);hRz=setTimeout(()=>{if(S.role&&$("v-accueil").classList.contains("on"))renderAccueil();},200);});

/* ================= v9 : courbe de trésorerie ================= */
const MOISC=["janv.","févr.","mars","avr.","mai","juin","juil.","août","sept.","oct.","nov.","déc."];
function tresoSeries(){
  const ls=M.lines.filter(l=>l.iso).slice().sort((a,b)=>a.iso.localeCompare(b.iso));
  const end=today(), d0=new Date(Date.now()-365*864e5).toISOString().slice(0,10); let bal=0,i=0; const pts=[];
  while(i<ls.length&&ls[i].iso<d0){bal+=ls[i].rec-ls[i].dep;i++;}
  pts.push([d0,bal]);
  for(;i<ls.length&&ls[i].iso<=end;i++){bal+=ls[i].rec-ls[i].dep;const p=pts[pts.length-1];if(p[0]===ls[i].iso)p[1]=bal;else pts.push([ls[i].iso,bal]);}
  pts.push([end,bal]); return pts;
}
function heroChart(){
  const box=$("hchart"); if(!box)return;
  const pts=tresoSeries(), W=Math.max(260,Math.round(box.clientWidth||560)), H=W<480?170:230, L=8, Rm=8, T=14, B=24;
  const t=s=>Date.parse(s), x0=t(pts[0][0]), x1=t(pts[pts.length-1][0]), vals=pts.map(p=>p[1]), lo=Math.min(...vals,0), hi=Math.max(...vals,1);
  const X=s=>L+((t(s)-x0)/(x1-x0||1))*(W-L-Rm), Y=v=>T+(1-(v-lo)/(hi-lo||1))*(H-T-B);
  let d=""; pts.forEach((p,j)=>{d+=(j?"L":"M")+X(p[0]).toFixed(1)+" "+Y(p[1]).toFixed(1);if(j<pts.length-1)d+="L"+X(pts[j+1][0]).toFixed(1)+" "+Y(p[1]).toFixed(1);});
  const area=d+`L${X(pts[pts.length-1][0]).toFixed(1)} ${H-B}L${L} ${H-B}Z`;
  let g=`<defs><linearGradient id="hcG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb547" stop-opacity=".38"/><stop offset="1" stop-color="#ffb547" stop-opacity="0"/></linearGradient></defs>`;
  for(const v of [hi,(hi+lo)/2]){g+=`<line x1="${L}" x2="${W-Rm}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="hcg"/><text x="${L+2}" y="${(Y(v)-5).toFixed(1)}" class="hct">${esc(fm0(v))}</text>`;}
  const dt=new Date(x0); dt.setDate(1); dt.setMonth(dt.getMonth()+1); const step=W<480?3:2; let k=0;
  while(dt.getTime()<x1){if(k%step===0){const xx=L+((dt.getTime()-x0)/(x1-x0||1))*(W-L-Rm);if(xx<W-40)g+=`<text x="${xx.toFixed(1)}" y="${H-6}" class="hct">${MOISC[dt.getMonth()]}${dt.getMonth()===0?" "+dt.getFullYear():""}</text>`;}dt.setMonth(dt.getMonth()+1);k++;}
  const lx=X(pts[pts.length-1][0]), ly=Y(pts[pts.length-1][1]);
  g+=`<path d="${area}" fill="url(#hcG)"/><path d="${d}" class="hcl"/><circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="4.5" class="hcd"/>
    <g id="hcTip" visibility="hidden"><line y1="${T}" y2="${H-B}" class="hcx"/><circle r="4" class="hcd"/><text class="hcv" y="${T-2}"></text></g>`;
  box.innerHTML=`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Évolution de la trésorerie sur douze mois">${g}</svg>`;
  const svg=box.firstChild, tip=svg.querySelector("#hcTip");
  svg.onpointermove=e=>{const r=svg.getBoundingClientRect(), px=(e.clientX-r.left)*(W/r.width), tt=x0+Math.max(0,Math.min(1,(px-L)/(W-L-Rm)))*(x1-x0);
    let p=pts[0]; for(const q of pts){if(t(q[0])<=tt)p=q;else break;}
    const xx=L+((tt-x0)/(x1-x0||1))*(W-L-Rm), tx=tip.querySelector("text");
    tip.setAttribute("visibility","visible"); tip.querySelector("line").setAttribute("x1",xx);tip.querySelector("line").setAttribute("x2",xx);
    tip.querySelector("circle").setAttribute("cx",xx);tip.querySelector("circle").setAttribute("cy",Y(p[1]));
    tx.textContent=fdate(new Date(tt).toISOString().slice(0,10))+" · "+fm(p[1]); tx.setAttribute("x",xx); tx.setAttribute("text-anchor",xx>W-150?"end":xx<150?"start":"middle");};
  svg.onpointerleave=()=>tip.setAttribute("visibility","hidden");
  return pts[pts.length-1][1]-pts[0][1];
}
// phrase de bilan d'un événement, en clair
function evStory(e){
  const top=o=>Object.entries(o).filter(([,v])=>v>0.005).sort((a,b)=>b[1]-a[1])[0], r=top(e.recCat), d=top(e.depCat), out=[];
  if(e.upcoming)out.push(`<b>${esc(e.name)}</b> est en préparation : ${fm(e.dep)} déjà payés${e.rec>0?" et "+fm(e.rec)+" déjà reçus":""}.`);
  else out.push(Math.abs(e.res)<0.005?`<b>${esc(e.name)}</b> est à l'équilibre.`:`<b>${esc(e.name)}</b> a ${e.res>0?"rapporté":"coûté"} <b class="${cls(e.res)}">${fm(Math.abs(e.res))}</b> au comité.`);
  if(r)out.push(`Ce qui a le plus rapporté : ${esc(r[0].toLowerCase())} (${fm(r[1])}).`);
  if(d)out.push(`Ce qui a le plus coûté : ${esc(d[0].toLowerCase())} (${fm(d[1])}).`);
  if(e.subv>0&&!e.upcoming)out.push(`Sans la subvention de ${fm(e.subv)}, le résultat serait de ${sg(e.resHS)}.`);
  return out.join(" ");
}

/* ================= connexion ================= */
let signup=false;
function authMsg(t,err){const m=$("authMsg");m.textContent=t||"";m.hidden=!t;m.classList.toggle("err",!!err);}
$("aSwitch").onclick=()=>{signup=!signup;$("fldNom").hidden=!signup;$("aNom").required=signup;$("aGo").textContent=signup?"Créer mon compte":"Se connecter";$("aSwitch").textContent=signup?"J'ai déjà un compte":"Créer mon compte";$("aPw").autocomplete=signup?"new-password":"current-password";authMsg("");};
$("fLogin").addEventListener("submit",async e=>{
  e.preventDefault(); authMsg(""); $("aGo").disabled=true;
  try{ if(signup)await store.signUp($("aNom").value.trim(),$("aMail").value.trim(),$("aPw").value); else await store.signIn($("aMail").value.trim(),$("aPw").value); }
  catch(err){authMsg(fbErr(err),true);}
  $("aGo").disabled=false;
});
$("aReset").onclick=async()=>{const m=$("aMail").value.trim();if(!m){authMsg("Saisissez d'abord votre adresse e-mail.",true);return;}try{await store.reset(m);authMsg("Un e-mail de réinitialisation vient d'être envoyé à "+m+".");}catch(err){authMsg(fbErr(err),true);}};
$("bOut").onclick=()=>store.signOut(); $("wOut").onclick=()=>store.signOut(); $("wRetry").onclick=()=>location.reload();

/* ================= démarrage ================= */
let installEvt=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvt=e;$("bInstall").hidden=false;if(S.role)renderReglages();});
window.addEventListener("appinstalled",()=>{installEvt=null;$("bInstall").hidden=true;flash("Application installée.");});
async function doInstall(){if(!installEvt)return;installEvt.prompt();try{await installEvt.userChoice;}catch(e){}installEvt=null;$("bInstall").hidden=true;if(S.role)renderReglages();}
$("bInstall").onclick=doInstall; $("instBtn").onclick=doInstall;
window.addEventListener("online",()=>{render();if(!DEMO)flash("Connexion rétablie : synchronisation en cours.");});
window.addEventListener("offline",render);
if("serviceWorker" in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register("sw.js").catch(()=>{});
$("assoA").textContent=ASSO;
onData=render;
try{
  if(DEMO)store=demoStore();
  else if(typeof firebase==="undefined")throw new Error("Les bibliothèques Firebase n'ont pas pu se charger. Vérifiez la connexion Internet puis rechargez la page.");
  else store=firebaseStore();
}catch(e){$("scrLoad").innerHTML=`<div class="msg err">${esc(e.message||e)}</div>`;}
render();
/* ================= v12 : documents et Google Drive ================= */
// Pièce : {n: nom, u: lien, id: identifiant Drive, t: type, m: type de fichier, d: date}
const DOC_TYPES={facture:"Facture",devis:"Devis",recu:"Reçu fiscal",logo:"Logo",contrat:"Contrat",assurance:"Assurance",cr:"Compte rendu",autre:"Autre"};
const dcfg=()=>P().drive||{};
const driveOn=()=>!!(dcfg().clientId&&dcfg().apiKey);
const DRV={tok:null,exp:0,folders:{}};
const ICON_CLIP=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="clip"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"/></svg>`;
function loadScript(src){
  return new Promise((ok,ko)=>{
    const old=document.querySelector(`script[src="${src}"]`);
    if(old){if(old.dataset.ok)return ok();old.addEventListener("load",()=>ok());old.addEventListener("error",()=>ko(new Error("Chargement impossible.")));return;}
    const s=document.createElement("script"); s.src=src; s.async=true;
    s.onload=()=>{s.dataset.ok="1";ok();}; s.onerror=()=>ko(new Error("Chargement impossible : vérifiez la connexion internet."));
    document.head.appendChild(s);
  });
}
// à charger tôt : la fenêtre de connexion Google doit s'ouvrir directement au clic, sinon le navigateur la bloque
const driveWarm=()=>{if(driveOn()&&!(DRV.tok&&Date.now()<DRV.exp-60000)&&window.google&&google.accounts)driveToken().catch(()=>{});};
function drivePreload(){if(driveOn()){loadScript("https://accounts.google.com/gsi/client").catch(()=>{});loadScript("https://apis.google.com/js/api.js").catch(()=>{});}}
function driveToken(){
  if(DRV.tok&&Date.now()<DRV.exp-60000)return Promise.resolve(DRV.tok);
  const c=dcfg(); if(!driveOn())return Promise.reject(new Error("Google Drive n'est pas encore relié : Réglages → Google Drive."));
  const go=()=>new Promise((ok,ko)=>{
    const tc=google.accounts.oauth2.initTokenClient({client_id:c.clientId,scope:"https://www.googleapis.com/auth/drive",
      callback:r=>{if(!r||r.error)return ko(new Error("Accès au Drive refusé."));DRV.tok=r.access_token;DRV.exp=Date.now()+(+r.expires_in||3600)*1000;renderDriveState();ok(DRV.tok);},
      error_callback:e=>ko(new Error(e&&e.type==="popup_closed"?"Fenêtre Google fermée avant la fin.":e&&e.type==="popup_failed_to_open"?"Le navigateur a bloqué la fenêtre Google : autorisez les fenêtres pour ce site.":"Connexion à Google impossible."))});
    tc.requestAccessToken({prompt:""});
  });
  if(DRV.pend)return DRV.pend;
  DRV.pend=(window.google&&google.accounts&&google.accounts.oauth2?go():loadScript("https://accounts.google.com/gsi/client").then(go));
  DRV.pend.then(()=>{DRV.pend=null;},()=>{DRV.pend=null;});
  return DRV.pend;
}
async function gfetch(url,opt,retry){
  const tok=await driveToken();
  const r=await fetch(url,Object.assign({},opt,{headers:Object.assign({Authorization:"Bearer "+tok},(opt&&opt.headers)||{})}));
  if(r.status===401&&!retry){DRV.tok=null;return gfetch(url,opt,true);}
  if(!r.ok){let m="";try{m=(await r.json()).error.message;}catch(e){}throw new Error("Google Drive : "+(m||("erreur "+r.status)));}
  return r;
}
const GD="https://www.googleapis.com/drive/v3/files", GU="https://www.googleapis.com/upload/drive/v3/files";
const FIELDS="id,name,mimeType,webViewLink,size";
async function driveFolder(path){
  // path : ["2026","FETE 2026"] sous le dossier du comité, créé au besoin et mémorisé
  const c=dcfg(); let parent=c.rootId;
  if(!parent){
    const r=await (await gfetch(GD+"?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:"Comité des fêtes – Documents",mimeType:"application/vnd.google-apps.folder"})})).json();
    parent=r.id; await store.commit([{t:"merge",col:"parametres",id:"general",data:{drive:Object.assign({},dcfg(),{rootId:parent,rootName:"Comité des fêtes – Documents"})}}],{action:"Réglages",texte:"Dossier « Comité des fêtes – Documents » créé dans le Drive"});
  }
  const fx=k=>DRV.folders[k]||(dcfg().folders||{})[k];
  const full=fx([parent,...path].join("/"))||(path.length>1&&fx([parent,"*",...path.slice(1)].join("/")));
  if(full)return full;
  let key=parent;
  for(const part of path){
    key+=(key?"/":"")+part;
    const known=DRV.folders[key]||(dcfg().folders||{})[key];
    if(known){parent=known;continue;}
    const q=`'${parent}' in parents and name='${String(part).replace(/'/g,"\\'")}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    const l=await (await gfetch(GD+"?fields=files(id)&q="+encodeURIComponent(q))).json();
    let id=l.files&&l.files[0]&&l.files[0].id;
    if(!id)id=(await (await gfetch(GD+"?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:part,mimeType:"application/vnd.google-apps.folder",parents:[parent]})})).json()).id;
    DRV.folders[key]=id; parent=id;
  }
  const f=Object.assign({},dcfg().folders||{},DRV.folders);
  if(JSON.stringify(f)!==JSON.stringify(dcfg().folders||{}))store.commit([{t:"merge",col:"parametres",id:"general",data:{drive:Object.assign({},dcfg(),{folders:f})}}],[]).catch(()=>{});
  return parent;
}
async function shrinkImage(file){
  // photos de factures prises au téléphone : réduites à 2000 px pour un envoi rapide
  if(!/^image\/(jpeg|png|webp|heic)/.test(file.type)||file.size<700000)return file;
  try{
    const bmp=await createImageBitmap(file), k=Math.min(1,2000/Math.max(bmp.width,bmp.height));
    const cv=document.createElement("canvas"); cv.width=Math.round(bmp.width*k); cv.height=Math.round(bmp.height*k);
    cv.getContext("2d").drawImage(bmp,0,0,cv.width,cv.height);
    const b=await new Promise(r=>cv.toBlob(r,"image/jpeg",0.82));
    return b&&b.size<file.size?new File([b],file.name.replace(/\.\w+$/,"")+".jpg",{type:"image/jpeg"}):file;
  }catch(e){return file;}
}
async function driveUpload(file,path,name){
  const parent=await driveFolder(path), fd=new FormData();
  fd.append("metadata",new Blob([JSON.stringify({name:name||file.name,parents:[parent]})],{type:"application/json"}));
  fd.append("file",file);
  return (await gfetch(GU+"?uploadType=multipart&fields="+FIELDS,{method:"POST",body:fd})).json();
}
async function driveDownload(id){return (await gfetch(GD+"/"+id+"?alt=media")).arrayBuffer();}
async function drivePick(opt){
  opt=opt||{};
  const tok=await driveToken();
  if(!(window.google&&google.picker)){await loadScript("https://apis.google.com/js/api.js");await new Promise(r=>gapi.load("picker",r));}
  return new Promise(ok=>{
    // onglets : Mon Drive (navigation dans les dossiers), Partagés avec moi, Drives partagés
    const G=google.picker, folder=opt.mime==="application/vnd.google-apps.folder";
    const mk=(label,f)=>{const v=new G.DocsView(folder?G.ViewId.FOLDERS:G.ViewId.DOCS).setIncludeFolders(true);if(folder&&v.setSelectFolderEnabled)v.setSelectFolderEnabled(true);if(opt.mime)v.setMimeTypes(opt.mime);f(v);if(v.setLabel)v.setLabel(label);return v;};
    const b=new G.PickerBuilder()
      .addView(mk("Mon Drive",v=>v.setParent("root")))
      .addView(mk("Partagés avec moi",v=>v.setOwnedByMe(false)))
      .addView(mk("Drives partagés",v=>v.setEnableDrives&&v.setEnableDrives(true)));
    if(!folder)b.addView(new G.DocsUploadView());
    if(G.Feature.SUPPORT_DRIVES)b.enableFeature(G.Feature.SUPPORT_DRIVES);
    b
      .setOAuthToken(tok).setDeveloperKey(dcfg().apiKey).setLocale("fr").setTitle(opt.title||"Choisir dans le Drive")
      .setCallback(d=>{if(d.action===google.picker.Action.PICKED)ok((d.docs||[]).map(x=>({n:x.name,u:x.url,id:x.id,m:x.mimeType})));else if(d.action===google.picker.Action.CANCEL)ok([]);});
    if(dcfg().appId)b.setAppId(String(dcfg().appId));
    if(opt.multi!==false)b.enableFeature(google.picker.Feature.MULTISELECT_ENABLED);
    b.build().setVisible(true);
  });
}
const docIcon=m=>/pdf/.test(m||"")?"PDF":/image/.test(m||"")?"IMG":/sheet|excel/.test(m||"")?"XLS":/word|document/.test(m||"")?"DOC":"LIEN";
function docChip(d,rm,noT){
  return `<span class="dchip"><span class="dk">${docIcon(d.m)}</span>${d.u?`<a href="${esc(d.u)}" target="_blank" rel="noopener">${esc(d.n||"Document")}</a>`:`<span>${esc(d.n||"Document")}</span>`}${!noT&&d.t&&DOC_TYPES[d.t]?`<span class="small muted">${esc(DOC_TYPES[d.t])}</span>`:""}${rm&&(rm.startsWith("e:")?canWrite():/^[lr]:/.test(rm)?canEnc():canDoc())?`<button type="button" class="dx" data-docrm="${esc(rm)}" aria-label="Retirer ${esc(d.n||"")}">×</button>`:""}</span>`;
}

/* ---------- ajout de documents (appareil, Drive, lien) ---------- */
let DOCX=null;   // contexte : {kind:"ecr"|"ev"|"gen"|"ann-logo"|"ann-recu", ...}
function docPath(c){
  const y=String(c.annee||yearOf(c.evenement||"")||today().slice(0,4));
  if(c.kind==="ann-logo")return ["Logos"];
  if(c.kind==="ann-recu")return [y,"Reçus fiscaux"];
  if(c.evenement)return [String(yearOf(c.evenement)||y),eventKey(c.evenement).parent];
  return [y,"Comité"];
}
function openDocAdd(c){
  DOCX=c; driveWarm();
  const ttl={ecr:"Joindre une pièce à l'opération","ann-logo":"Logo de l'annonceur","ann-recu":"Reçu fiscal",ev:"Document de l'événement",gen:"Ajouter un document"}[c.kind]||"Ajouter un document";
  $("dTitle").textContent=ttl; $("dCtx").textContent=c.label||"";
  const fixed=c.kind==="ann-logo"||c.kind==="ann-recu";
  $("dTypeF").hidden=fixed;
  $("dType").innerHTML=Object.entries(DOC_TYPES).filter(([k])=>k!=="logo"&&k!=="recu").map(([k,l])=>`<option value="${k}" ${k===(c.type||"facture")?"selected":""}>${l}</option>`).join("");
  $("dEvF").hidden=c.kind!=="gen";
  if(c.kind==="gen"){$("dEv").innerHTML=`<option value="">Aucun (document du comité)</option>`+allEventNames().sort((a,b)=>(yearOf(b)||0)-(yearOf(a)||0)||a.localeCompare(b,"fr")).map(n=>`<option>${esc(n)}</option>`).join("");$("dEv").value=c.evenement||"";$("dYear").value=c.annee||today().slice(0,4);}
  $("dYearF").hidden=c.kind!=="gen";
  $("dFile").accept=c.kind==="ann-logo"?"image/*,application/pdf,.svg,.ai,.eps":"image/*,application/pdf,.doc,.docx,.xls,.xlsx,.odt,.ods";
  $("dFile").multiple=c.kind!=="ann-logo"&&c.kind!=="ann-recu";
  const viaScript=!!(HA().url&&HA().key);
  $("dDriveB").disabled=!driveOn(); $("dDev").disabled=!driveOn()&&!viaScript;
  $("dNoDrive").hidden=driveOn()||viaScript;
  $("dUrl").value=""; $("dName").value=""; $("dErr").hidden=true; $("dProg").hidden=true;
  $("dlgDoc").showModal();
}
function docCtxNow(){
  const c=Object.assign({},DOCX);
  if(c.kind==="gen"){c.evenement=$("dEv").value||"";c.annee=$("dYear").value||today().slice(0,4);}
  return c;
}
async function docsAttach(c,docs){
  if(!docs.length)return;
  const t=c.kind==="ann-logo"?"logo":c.kind==="ann-recu"?"recu":($("dType").value||"autre"), d0=today();
  docs=docs.map(d=>Object.assign({t,d:d0},d));
  if(c.kind==="ecr"){ePieces=ePieces.concat(docs);renderEPieces();flash(`${docs.length} pièce(s) jointe(s) : enregistrez l'opération pour les garder.`);return;}
  if(c.kind==="ann-logo"||c.kind==="ann-recu"){
    const a=S.annonceurs.find(x=>x.id===c.id); if(!a)return;
    const data={};
    if(c.kind==="ann-logo")data.logo=Object.assign({},docs[0]);
    else{const enc=JSON.parse(JSON.stringify(a.encarts||{}));enc[c.annee]=Object.assign({montant:0,statut:"paye"},enc[c.annee]||{},{recu:docs[0]});if(!enc[c.annee].cerfa||enc[c.annee].cerfa==="afaire")enc[c.annee].cerfa=c.sent?"mail":"afaire";data.encarts=enc;}
    await run(store.commit([{t:"update",col:"annonceurs",id:a.id,data}],{action:"Documents",texte:`${a.nom} : ${c.kind==="ann-logo"?"logo":"reçu fiscal "+c.annee} ${docs[0].n}`}),"Document rattaché.");
    if($("dlgA").open&&aEditing&&aEditing.id===a.id){aEditing=S.annonceurs.find(x=>x.id===a.id)||aEditing;renderAnnDocs();}
    return;
  }
  const ops=docs.map(({id,...d})=>({t:"set",col:"documents",id:store.newId("documents"),data:Object.assign({},d,id?{fid:id}:{},{annee:String(c.annee||yearOf(c.evenement||"")||d0.slice(0,4)),evenement:c.evenement||"",par:S.user.nom})}));
  await run(store.commit(ops,{action:"Documents",texte:`${docs.length} document(s) ajouté(s)${c.evenement?" à "+c.evenement:""} : ${docs.map(d=>d.n).join(", ")}`}),`${docs.length} document(s) ajouté(s).`);
}
async function docsFromDevice(files){
  const c=docCtxNow(), out=[], path=docPath(c), prog=$("dProg");
  prog.hidden=false;
  try{
    for(let i=0;i<files.length;i++){
      prog.textContent=`Envoi vers le Drive : ${i+1} / ${files.length} (${files[i].name})…`;
      let f=c.kind==="ann-logo"?files[i]:await shrinkImage(files[i]);
      const name=c.kind==="ann-logo"&&c.nom?`${c.nom} – logo${(f.name.match(/\.\w+$/)||[""])[0]}`:c.kind==="ann-recu"&&c.nom?`COMITE_BDB_CERFA_encart_${c.annee}_${c.nom.replace(/[^\w-]+/g,"_")}${(f.name.match(/\.\w+$/)||[".pdf"])[0]}`:c.kind==="ecr"&&c.prefix?`${c.prefix} – ${f.name}`:f.name;
      const r=await driveUpload(f,path,name);
      out.push({n:r.name,u:r.webViewLink,id:r.id,m:r.mimeType});
    }
    $("dlgDoc").close(); await docsAttach(c,out);
  }catch(e){$("dErr").textContent=e.message||String(e);$("dErr").hidden=false;}
  finally{prog.hidden=true;}
}
$("dFile").addEventListener("change",e=>{const fs=[...e.target.files];e.target.value="";if(fs.length)docsFromDevice(fs);});
$("dDev").onclick=()=>$("dFile").click();
$("dDriveB").onclick=async()=>{
  try{const c=docCtxNow(), l=await drivePick({multi:$("dFile").multiple,title:$("dTitle").textContent});if(!l.length)return;$("dlgDoc").close();await docsAttach(c,l.map(d=>Object.assign(d,{u:d.u||`https://drive.google.com/file/d/${d.id}/view`})));}
  catch(e){$("dErr").textContent=e.message||String(e);$("dErr").hidden=false;}
};
$("dLinkB").onclick=async()=>{
  const u=$("dUrl").value.trim(); if(!/^https?:\/\//.test(u)){$("dErr").textContent="Collez un lien qui commence par https://";$("dErr").hidden=false;return;}
  const c=docCtxNow(), n=$("dName").value.trim()||decodeURIComponent((u.split("?")[0].split("/").filter(Boolean).pop())||"Document");
  $("dlgDoc").close(); await docsAttach(c,[{n,u,m:/\.pdf/i.test(u)?"application/pdf":""}]);
};

/* ---------- pièces d'une opération ---------- */
let ePieces=[];
function renderEPieces(){
  $("ePieces").innerHTML=ePieces.map((d,i)=>docChip(d,"e:"+i)).join("")||`<span class="small muted">Aucune pièce.</span>`;
}
$("eAddPiece").onclick=()=>{
  const evt=$("eEvt").value;
  if(!evt||evt==="__new"){$("eErr").textContent="Choisissez d'abord l'événement : la pièce sera rangée dans son dossier.";$("eErr").hidden=false;return;}
  openDocAdd({kind:"ecr",evenement:evt,annee:($("eDate").value||today()).slice(0,4),label:`${evt} · ${$("eDes").value.trim()||"nouvelle opération"}`,prefix:[$("eDate").value,$("eDes").value.trim()].filter(Boolean).join(" ").replace(/[\\/:*?"<>|]+/g," ").slice(0,60),type:$("eRec").checked?"autre":"facture"});
};
const ecrById=()=>new Map(S.ecr.map(e=>[e.id,e]));

/* ---------- vue Documents ---------- */
function allDocs(){
  const out=[], E=ecrById();
  for(const d of S.documents)out.push(Object.assign({},d,{src:"doc",ref:d.evenement||"Comité",key:"d:"+d.id}));
  for(const e of S.ecr)(e.pieces||[]).forEach((d,i)=>out.push(Object.assign({},d,{src:"ecr",annee:String((e.date||"").slice(0,4)||""),evenement:eventKey(e.evenement||"").parent,ref:`${e.designation} · ${fm((+e.recette||0)||(+e.depense||0))}`,ecr:e.id,key:`p:${e.id}:${i}`})));
  for(const a of S.annonceurs){
    if(a.logo&&a.logo.u)out.push(Object.assign({},a.logo,{t:"logo",src:"ann",annee:"",evenement:"",ref:a.nom,ann:a.id,key:"l:"+a.id}));
    for(const [y,c] of Object.entries(a.encarts||{}))if(c&&c.recu)out.push(Object.assign({},c.recu,{t:"recu",src:"ann",annee:String(y),evenement:"ENCART PUB "+y,ref:`${a.nom}${c.num?" · n° "+c.num:""}`,ann:a.id,key:`r:${a.id}:${y}`}));
  }
  return out;
}
let docF={t:"",y:""};
function renderDocuments(){
  const all=allDocs(), ys=[...new Set(all.map(d=>d.annee).filter(Boolean))].sort().reverse(), q=strip($("docQ").value);
  if(docF.y&&!ys.includes(docF.y))docF.y="";
  $("docYear").innerHTML=`<option value="">Toutes les années</option>`+ys.map(y=>`<option ${y===docF.y?"selected":""}>${y}</option>`).join("");
  const cnt=t=>all.filter(d=>(!docF.y||d.annee===docF.y)&&(!t||d.t===t)).length;
  $("docChips").innerHTML=[["","Tous"],...Object.entries(DOC_TYPES)].map(([k,l])=>{const n=cnt(k);return n||!k?`<button type="button" class="chip ${docF.t===k?"on":""}" data-docf="${k}">${l} · ${n}</button>`:"";}).join("");
  const ls=all.filter(d=>(!docF.y||d.annee===docF.y)&&(!docF.t||d.t===docF.t)&&(!q||strip(`${d.n} ${d.ref} ${d.evenement}`).includes(q))).sort((a,b)=>String(b.d||"").localeCompare(String(a.d||""))||String(a.n).localeCompare(String(b.n)));
  $("docTable").innerHTML=`<thead><tr><th>Document</th><th>Type</th><th>Événement</th><th>Rattaché à</th><th>Ajouté le</th>${canDoc()?"<th></th>":""}</tr></thead><tbody>${ls.map(d=>`<tr><td>${docChip(d,null,1)}</td><td class="small">${esc(DOC_TYPES[d.t]||"")}</td><td class="small">${d.evenement?`<button type="button" class="link" data-ev="${esc(eventKey(d.evenement).parent)}">${esc(eventKey(d.evenement).parent)}</button>`:"·"}</td><td class="small">${d.ecr&&canWrite()?`<button type="button" class="link" data-edit="${esc(d.ecr)}">${esc(d.ref)}</button>`:d.ann&&canWrite()?`<button type="button" class="link" data-aedit="${esc(d.ann)}">${esc(d.ref)}</button>`:esc(d.ref||"")}</td><td class="small num">${d.d?fdate(d.d):"·"}</td>${canDoc()?`<td>${d.src==="doc"&&canDoc()?`<button type="button" class="mini" data-docrm="${esc(d.key)}">Retirer</button>`:""}</td>`:""}</tr>`).join("")||`<tr><td colspan="6" class="muted">${all.length?"Aucun document pour ce filtre.":"Aucun document pour l'instant. Ajoutez des factures depuis une opération, des reçus et logos depuis la fiche d'un annonceur, ou un document du comité avec « + Ajouter »."}</td></tr>`}</tbody>`;
  $("docState").innerHTML=driveOn()?(dcfg().rootId?`Rangés dans le Drive, dossier <a href="https://drive.google.com/drive/folders/${esc(dcfg().rootId)}" target="_blank" rel="noopener">${esc(dcfg().rootName||"du comité")}</a>.`:"Le dossier du comité sera créé dans le Drive au premier envoi."):`Google Drive n'est pas relié : seuls les liens collés sont possibles. <a href="#reglages">Relier le Drive</a>`;
}
$("docQ").addEventListener("input",renderDocuments);
$("docYear").addEventListener("change",e=>{docF.y=e.target.value;renderDocuments();});
$("docAdd").onclick=()=>openDocAdd({kind:"gen",annee:docF.y||today().slice(0,4),type:"autre"});
function renderEvDocs(name){
  const ds=allDocs().filter(d=>d.evenement&&eventKey(d.evenement).parent===name);
  $("evDocs").innerHTML=ds.length?`<div class="dlist">${ds.map(d=>`<div class="drow">${docChip(d,d.src==="doc"?d.key:null)}<span class="small muted">${esc(d.ref||"")}</span></div>`).join("")}</div>`:`<p class="muted" style="margin:0">Aucun document pour ${esc(name)}. Les factures jointes aux opérations apparaîtront ici.</p>`;
}
$("evDocAdd").onclick=()=>openDocAdd({kind:"ev",evenement:FICHE,annee:String(yearOf(FICHE)||today().slice(0,4)),label:FICHE,type:"facture"});

/* ---------- retrait d'un document ---------- */
document.addEventListener("click",async e=>{
  let t;
  if((t=e.target.closest("[data-docf]"))){docF.t=t.dataset.docf;renderDocuments();return;}
  if((t=e.target.closest("[data-docrm]"))){
    const k=t.dataset.docrm;
    if(k.startsWith("e:")){ePieces.splice(+k.slice(2),1);renderEPieces();return;}
    if(!await ask("Retirer ce document de l'application ? Le fichier reste dans le Drive.","Retirer"))return;
    if(k.startsWith("d:"))await run(store.commit([{t:"delete",col:"documents",id:k.slice(2)}],{action:"Documents",texte:"Document retiré"}),"Document retiré.");
    else if(k.startsWith("l:")){const a=S.annonceurs.find(x=>x.id===k.slice(2));if(a)await run(store.commit([{t:"update",col:"annonceurs",id:a.id,data:{logo:null}}],{action:"Documents",texte:`${a.nom} : logo retiré`}),"Logo retiré.");}
    else if(k.startsWith("r:")){const [,id,y]=k.split(":"),a=S.annonceurs.find(x=>x.id===id);if(a){const enc=JSON.parse(JSON.stringify(a.encarts||{}));if(enc[y]){delete enc[y].recu;delete enc[y].num;}await run(store.commit([{t:"update",col:"annonceurs",id:a.id,data:{encarts:enc}}],{action:"Documents",texte:`${a.nom} : reçu ${y} retiré`}),"Reçu retiré.");}}
    if($("dlgA").open&&aEditing){aEditing=S.annonceurs.find(x=>x.id===aEditing.id)||aEditing;renderAnnDocs();}
  }
});

/* ---------- annonceur : logo, reçu fiscal, coordonnées pour le CERFA ---------- */
function renderAnnDocs(){
  const a=aEditing, y=aYear;
  $("anDocs").hidden=!a;
  if(!a)return;
  const c=(a.encarts||{})[y];
  $("anLogoD").innerHTML=a.logo&&a.logo.u?docChip(a.logo,"l:"+a.id):`<span class="small muted">Aucun logo.</span>`;
  $("anRecuD").innerHTML=c&&c.recu?docChip(c.recu,`r:${a.id}:${y}`)+(c.num?` <span class="small muted">n° ${esc(c.num)}</span>`:""):`<span class="small muted">Aucun reçu ${y}.</span>`;
  $("anGen").hidden=!(c&&c.statut==="paye"&&+c.montant>0);
  $("anGen").textContent=c&&c.recu?`Refaire le reçu ${y}`:`Générer le reçu ${y}`;
  $("anSend").hidden=!(c&&c.recu&&c.recu.u);
  $("anRecuY").textContent=y;
}
const _openAnn=openAnn;
openAnn=function(id){
  _openAnn(id);
  const a=aEditing||{};
  $("anForme").value=a.forme||""; $("anSiren").value=a.siren||""; $("anNum").value=a.adrNum||""; $("anRue").value=a.adrRue||""; $("anCp").value=a.adrCp||""; $("anVille").value=a.adrVille||"";
  renderAnnDocs();
};
$("anLogoAdd").onclick=()=>{if(!aEditing)return;openDocAdd({kind:"ann-logo",id:aEditing.id,nom:aEditing.nom,label:aEditing.nom});};
$("anRecuAdd").onclick=()=>{if(!aEditing)return;openDocAdd({kind:"ann-recu",id:aEditing.id,nom:aEditing.nom,annee:aYear,label:`${aEditing.nom} · ${aYear}`});};
$("anSend").onclick=async()=>{
  const a=aEditing, y=aYear, c=a&&(a.encarts||{})[y]; if(!c||!c.recu)return;
  const o=P().organisme||{}, sub=`Reçu fiscal ${y} – ${o.nom||ASSO||"Comité des fêtes"}`;
  const body=`Bonjour,\n\nVeuillez trouver votre reçu fiscal pour votre soutien ${y} (${fm(+c.montant||0)}) :\n${c.recu.u}\n\nMerci pour votre fidélité.\n\nLe trésorier\n${o.nom||ASSO||""}`;
  location.href=`mailto:${encodeURIComponent(a.email||"")}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(body)}`;
  const enc=JSON.parse(JSON.stringify(a.encarts)); enc[y].cerfa="mail";
  await run(store.commit([{t:"update",col:"annonceurs",id:a.id,data:{encarts:enc}}],{action:"Encarts",texte:`${a.nom} : reçu ${y} envoyé par mail`}),"Reçu marqué « envoyé par mail ».");
  aEditing=S.annonceurs.find(x=>x.id===a.id)||a; $("anCerfa").value="mail"; renderAnnDocs();
};

/* ---------- reçus fiscaux : génération du CERFA 2041-MEC-SD (16216) ---------- */
function enLettres(n){
  const U=["zéro","un","deux","trois","quatre","cinq","six","sept","huit","neuf","dix","onze","douze","treize","quatorze","quinze","seize","dix-sept","dix-huit","dix-neuf"],T=["","","vingt","trente","quarante","cinquante","soixante"];
  const sub100=n=>{if(n<20)return U[n];const t=Math.floor(n/10),u=n%10;if(t===7||t===9)return (t===7?"soixante":"quatre-vingt")+(u===1&&t===7?"-et-onze":"-"+U[10+u]);if(t===8)return "quatre-vingt"+(u?"-"+U[u]:"s");return T[t]+(u===1?"-et-un":u?"-"+U[u]:"");};
  const sub1000=n=>{const c=Math.floor(n/100),r=n%100;let s=c?(c>1?U[c]+"-cent":"cent")+(r?"":c>1?"s":""):"";if(r)s+=(s?"-":"")+sub100(r);return s;};
  const words=n=>{if(n===0)return "zéro";let s="";const mil=Math.floor(n/1e6),k=Math.floor(n%1e6/1000),r=n%1000;if(mil)s+=(mil>1?words(mil)+"-millions":"un-million");if(k)s+=(s?"-":"")+(k>1?sub1000(k).replace(/cents$/,"cent")+"-mille":"mille");if(r)s+=(s?"-":"")+sub1000(r);return s;};
  const e=Math.floor(n+1e-9), c=Math.round((n-e)*100);
  const w=words(e).replace(/-/g," ").replace(/ et /g," et ");
  return (w.charAt(0).toUpperCase()+w.slice(1))+(e>1?" euros":" euro")+(c?" et "+words(c).replace(/-/g," ")+(c>1?" centimes":" centime"):"");
}
const nextCerfa=()=>{let m=+((P().organisme||{}).prochainRecu)||0;for(const a of S.annonceurs)for(const c of Object.values(a.encarts||{}))if(c&&+c.num>=m)m=+c.num+1;return m||1;};
async function cerfaBytes(a,y,c,num){
  await loadScript("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js");
  const {PDFDocument,PDFName,StandardFonts}=PDFLib, o=P().organisme||{};
  const pdf=await PDFDocument.load(await (await fetch("cerfa-2041-mec-sd.pdf")).arrayBuffer()), form=pdf.getForm();
  const helv=await pdf.embedFont(StandardFonts.Helvetica);
  const set=(n,v)=>{try{form.getTextField(n).setText(String(v==null?"":v));}catch(e){}};
  const m=(+c.montant||0), mt=m.toFixed(2).replace(".",","), lettres=enLettres(m);
  set("a1",num); if(o.nom)set("a2",o.nom); if(o.rna)set("a4",o.rna); if(o.num!=null&&o.num!=="")set("a5",o.num); if(o.rue)set("a6",o.rue); if(o.cp)set("a7",o.cp); if(o.ville)set("a8",o.ville);
  set("a10",(o.objet||"FETE {annee} - ENCARTS").replace("{annee}",y));
  set("b4",a.nomLegal||a.nom); set("b5",a.forme||""); set("b6",a.siren||""); set("b7",a.adrNum||""); set("b8",a.adrRue||""); set("b9",a.adrCp||""); set("b10",a.adrVille||"");
  set("b15",mt); set("b16",lettres); set("b18",mt); set("b19",lettres);
  set("b20",c.date?fdate(c.date):""); set("b21",fdate(today()));
  // forme des versements : cases de la page 2 (valeur « A »)
  const box={Espece:"CAC2",Cheques:"CAC3",Virement:"CAC4",CB:"CAC4",SEPA:"CAC4"}[c.type]||(c.type?"CAC5":"");
  for(const n of ["CAC2","CAC3","CAC4","CAC5"]){
    try{const f=form.getField(n).acroField, on=n===box;
      f.dict.set(PDFName.of("V"),PDFName.of(on?"A":"Off"));
      for(const w of f.getWidgets()){const ap=w.dict.lookup(PDFName.of("AP")),N=ap&&ap.lookup(PDFName.of("N"));const hasA=N&&N.keys&&N.keys().some(k=>k.asString()==="/A");w.dict.set(PDFName.of("AS"),PDFName.of(on&&hasA?"A":"Off"));}
    }catch(e){}
  }
  form.updateFieldAppearances(helv); form.flatten();
  return pdf.save();
}
async function makeRecu(a,y,opts){
  const c=(a.encarts||{})[y]; if(!c||c.statut!=="paye"||!(+c.montant>0))throw new Error(`${a.nom} : encart ${y} non payé.`);
  const num=c.num||nextCerfa(), bytes=await cerfaBytes(a,y,c,num);
  const name=`COMITE_BDB_CERFA_encart_${y}_${a.nom.replace(/[^\wÀ-ÿ-]+/g,"_")}.pdf`;
  let doc={n:name,m:"application/pdf",t:"recu",d:today()};
  if(driveOn()||(HA().url&&HA().key)){const r=await driveUpload(new File([bytes],name,{type:"application/pdf"}),[String(y),"Reçus fiscaux"],name);doc=Object.assign(doc,{u:r.webViewLink,id:r.id});}
  else download(new Blob([bytes],{type:"application/pdf"}),name);
  const enc=JSON.parse(JSON.stringify(a.encarts)); enc[y]=Object.assign(enc[y],{recu:doc,num,cerfa:enc[y].cerfa&&enc[y].cerfa!=="refuse"?enc[y].cerfa:"afaire"});
  const ops=[{t:"update",col:"annonceurs",id:a.id,data:{encarts:enc}}];
  if(canWrite())ops.push({t:"merge",col:"parametres",id:"general",data:{organisme:Object.assign({},P().organisme||{},{prochainRecu:Math.max(+num+1,+((P().organisme||{}).prochainRecu)||0)})}});
  await store.commit(ops,{action:"Encarts",texte:`${a.nom} : reçu fiscal ${y} n° ${num} (${fm(+c.montant)})${doc.u?" rangé dans le Drive":""}`});
  return {num,doc};
}
$("anGen").onclick=async()=>{
  const a=aEditing, y=aYear; if(!a)return; driveWarm();
  const miss=[!a.siren&&"SIREN",!(a.adrRue&&a.adrCp&&a.adrVille)&&"adresse"].filter(Boolean);
  if(miss.length&&!await ask(`Il manque ${miss.join(" et ")} de ${a.nom} pour un reçu complet. Enregistrez d'abord la fiche avec ces informations, ou générez quand même.`,"Générer quand même"))return;
  try{$("anGen").disabled=true;const r=await makeRecu(a,y);flash(`Reçu n° ${r.num} généré${r.doc.u?" et rangé dans le Drive":" (téléchargé)"}.`);aEditing=S.annonceurs.find(x=>x.id===a.id)||a;renderAnnDocs();}
  catch(e){flash(e.message||String(e),true);} finally{$("anGen").disabled=false;}
};
$("aRecus").onclick=async()=>{
  driveWarm();
  const y=aYear, l=S.annonceurs.filter(a=>{const c=(a.encarts||{})[y];return c&&c.statut==="paye"&&+c.montant>0&&!c.recu&&c.cerfa!=="refuse";});
  if(!l.length){flash(`Tous les encarts payés en ${y} ont leur reçu.`);return;}
  const ok=l.filter(a=>a.siren&&a.adrVille), ko=l.filter(a=>!(a.siren&&a.adrVille));
  if(!await ask(`Générer ${l.length} reçu(s) fiscal(aux) ${y}, numérotés à partir du n° ${nextCerfa()}${driveOn()?", rangés dans le Drive":", téléchargés un par un"} ?${ko.length?`\n\n${ko.length} annonceur(s) sans SIREN ou adresse auront un reçu incomplet : ${ko.map(a=>a.nom).join(", ")}.`:""}`,"Générer"))return;
  let n=0;
  for(const a of l){try{flash(`Reçu ${n+1} / ${l.length} : ${a.nom}…`);await makeRecu(S.annonceurs.find(x=>x.id===a.id)||a,y);n++;}catch(e){flash(`${a.nom} : ${e.message||e}`,true);break;}}
  if(n)flash(`${n} reçu(s) ${y} généré(s).`);
};

/* ---------- reçus déjà faits : rattachement depuis le Drive ---------- */
let RLINK=null;
async function readCerfa(id){
  try{
    await loadScript("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js");
    const pdf=await PDFLib.PDFDocument.load(await driveDownload(id)), f=pdf.getForm(), g=n=>{try{return f.getTextField(n).getText()||"";}catch(e){return "";}};
    if(!g("b4")&&!g("b6"))return null;
    return {num:g("a1").trim(),nom:g("b4").trim(),forme:g("b5").trim(),siren:g("b6").replace(/\s+/g,""),adrNum:g("b7").trim(),adrRue:g("b8").trim(),adrCp:g("b9").trim(),adrVille:g("b10").trim(),montant:round2(parseNum(g("b18")||g("b15"))),date:parseDate(g("b20"))||parseDate(g("b21"))};
  }catch(e){return null;}
}
function matchAnn(txt){
  const k=annKey(txt); let best=null,score=0;
  for(const a of S.annonceurs){
    const ak=annKey(a.nom); if(!ak)continue;
    let s=k.includes(ak)?ak.length*2:0;
    if(!s){const toks=strip(a.nom).split(/[^a-z0-9]+/).filter(t=>t.length>=3&&!GENERIC.has(t));s=toks.filter(t=>k.includes(t)).reduce((x,t)=>x+t.length,0);}
    if(s>score){score=s;best=a;}
  }
  return score>=3?best:null;
}
$("aLinkRecus").onclick=async()=>{
  try{
    const l=await drivePick({mime:"application/pdf",title:"Choisir les reçus fiscaux déjà faits"}); if(!l.length)return;
    flash("Lecture des reçus…");
    const rows=[];
    for(const d of l){
      const info=await readCerfa(d.id), y=+(((d.n||"").match(/20\d\d/)||[])[0]||aYear);
      const a=matchAnn(d.n.replace(/\.pdf$/i,"").replace(/cerfa|encart|comite|bdb|recu/gi," "))||(info&&info.nom?matchAnn(info.nom):null);
      rows.push({d,info,y,a});
    }
    RLINK=rows;
    $("rlTable").innerHTML=`<thead><tr><th>Fichier</th><th>Annonceur</th><th>Année</th><th>Lu dans le reçu</th></tr></thead><tbody>${rows.map((r,i)=>`<tr><td class="small">${esc(r.d.n)}</td><td><select data-rla="${i}" aria-label="Annonceur"><option value="">· ne pas rattacher</option>${S.annonceurs.slice().sort((x,z)=>String(x.nom).localeCompare(String(z.nom),"fr")).map(a=>`<option value="${esc(a.id)}" ${r.a&&r.a.id===a.id?"selected":""}>${esc(a.nom)}</option>`).join("")}</select></td><td><input type="text" inputmode="numeric" data-rly="${i}" value="${r.y}" style="width:70px" aria-label="Année"></td><td class="small">${r.info?`${r.info.num?"n° "+esc(r.info.num)+" · ":`<span class="neg">sans numéro</span> · `}${fm(r.info.montant||0)} · SIREN ${esc(r.info.siren||"·")}`:"<span class=\"muted\">pas un formulaire CERFA lisible</span>"}</td></tr>`).join("")}</tbody>`;
    $("dlgRL").showModal();
  }catch(e){flash(e.message||String(e),true);}
};
$("fRL").addEventListener("submit",async ev=>{
  ev.preventDefault(); const rows=RLINK; if(!rows)return;
  const sent=$("rlSent").checked, ops=[], by=new Map(); let n=0, maxNum=0;
  rows.forEach((r,i)=>{
    const id=document.querySelector(`[data-rla="${i}"]`).value, y=parseInt(document.querySelector(`[data-rly="${i}"]`).value); if(!id||!y)return;
    const a=by.get(id)||JSON.parse(JSON.stringify(S.annonceurs.find(x=>x.id===id))); by.set(id,a);
    const enc=a.encarts=a.encarts||{}, c=enc[y]=enc[y]||{montant:(r.info&&r.info.montant)||0,statut:"paye"};
    c.recu={n:r.d.n,u:r.d.u||`https://drive.google.com/file/d/${r.d.id}/view`,id:r.d.id,m:"application/pdf",t:"recu",d:today()};
    if(r.info&&r.info.num){c.num=r.info.num;maxNum=Math.max(maxNum,+r.info.num||0);}
    if(sent&&c.cerfa!=="papier")c.cerfa="mail"; else if(!c.cerfa)c.cerfa="afaire";
    if(r.info){for(const k of ["forme","siren","adrNum","adrRue","adrCp","adrVille"])if(r.info[k]&&!a[k])a[k]=r.info[k]; if(r.info.nom&&!a.nomLegal&&annKey(r.info.nom)!==annKey(a.nom))a.nomLegal=r.info.nom;}
    n++;
  });
  by.forEach(a=>{const {id,...data}=a;ops.push({t:"set",col:"annonceurs",id,data});});
  if(maxNum&&canWrite())ops.push({t:"merge",col:"parametres",id:"general",data:{organisme:Object.assign({},P().organisme||{},{prochainRecu:Math.max(maxNum+1,+((P().organisme||{}).prochainRecu)||0)})}});
  if(!n){$("dlgRL").close();return;}
  if(await run(store.commit(ops,{action:"Encarts",texte:`${n} reçu(s) fiscal(aux) rattaché(s) depuis le Drive`}),`${n} reçu(s) rattaché(s).`)){$("dlgRL").close();RLINK=null;}
});

/* ---------- réglages : Google Drive et organisme ---------- */
function renderDriveState(){
  const c=dcfg();
  if(!$("gdState"))return;
  $("gdState").innerHTML=!driveOn()?`<span class="pill neutral">Non relié</span>`:DRV.tok&&Date.now()<DRV.exp?`<span class="pill good">Connecté</span>`:`<span class="pill warn">Relié, connexion à faire</span>`;
  $("gdRoot").innerHTML=c.rootId?`Dossier : <a href="https://drive.google.com/drive/folders/${esc(c.rootId)}" target="_blank" rel="noopener">${esc(c.rootName||"Comité des fêtes – Documents")}</a>`:driveOn()?"Le dossier « Comité des fêtes – Documents » sera créé au premier envoi.":"";
}
function renderDriveSettings(){
  const c=dcfg(), o=P().organisme||{};
  $("gdClient").value=c.clientId||""; $("gdKey").value=c.apiKey||""; $("gdApp").value=c.appId||"";
  $("orgNom").value=o.nom||"Comité des fêtes de la Bastide de Bousignac"; $("orgRna").value=o.rna||"W092001220"; $("orgNum").value=o.num||"1"; $("orgRue").value=o.rue||"Place du Général de Gaulle - Mairie"; $("orgCp").value=o.cp||"09500"; $("orgVille").value=o.ville||"LA BASTIDE DE BOUSIGNAC"; $("orgObjet").value=o.objet||"FETE {annee} - ENCARTS"; $("orgNext").value=nextCerfa();
  $("gdOrigin").textContent=location.origin;
  renderDriveState();
}
$("gdSave").onclick=async()=>{
  const d=Object.assign({},dcfg(),{clientId:$("gdClient").value.trim(),apiKey:$("gdKey").value.trim(),appId:$("gdApp").value.trim()});
  if(await run(store.commit([{t:"merge",col:"parametres",id:"general",data:{drive:d}}],{action:"Réglages",texte:"Liaison Google Drive enregistrée"}),"Liaison Google Drive enregistrée.")){DRV.tok=null;drivePreload();renderDriveState();}
};
$("gdConnect").onclick=async()=>{try{await driveToken();await driveFolder([]);renderDriveSettings();flash("Drive connecté.");}catch(e){flash(e.message||String(e),true);}};
$("gdPickRoot").onclick=async()=>{
  try{const l=await drivePick({multi:false,mime:"application/vnd.google-apps.folder",title:"Choisir le dossier du comité"});if(!l.length)return;
    await run(store.commit([{t:"merge",col:"parametres",id:"general",data:{drive:Object.assign({},dcfg(),{rootId:l[0].id,rootName:l[0].n})}}],{action:"Réglages",texte:`Dossier Drive du comité : ${l[0].n}`}),"Dossier choisi.");DRV.folders={};renderDriveSettings();}
  catch(e){flash(e.message||String(e),true);}
};
$("orgSave").onclick=()=>run(store.commit([{t:"merge",col:"parametres",id:"general",data:{organisme:{nom:$("orgNom").value.trim(),rna:$("orgRna").value.trim(),num:$("orgNum").value.trim(),rue:$("orgRue").value.trim(),cp:$("orgCp").value.trim(),ville:$("orgVille").value.trim(),objet:$("orgObjet").value.trim(),prochainRecu:parseInt($("orgNext").value)||nextCerfa()}}}],{action:"Réglages",texte:"Coordonnées du comité pour les reçus fiscaux"}),"Coordonnées enregistrées.");

function annData(a){const d=JSON.parse(JSON.stringify(a));delete d.id;return d;}
{const _od=onData;onData=()=>{_od();if(!DRV.pre&&S.ready&&(canWrite()||canDoc()||canEnc())&&driveOn()){DRV.pre=1;drivePreload();}};}

/* ---------- v12b : reprise de l'arborescence Drive existante ---------- */
const DTYPE_HINT=[[/cerfa|re[cç]u.?fisc/i,"recu"],[/logo/i,"logo"],[/devis/i,"devis"],[/factur|ticket|achat/i,"facture"],[/contrat|convention|sacem|guso/i,"contrat"],[/assuranc/i,"assurance"],[/compte.?rendu|\bcr\b|pv|proc[eè]s.?verbal|r[eé]union|ag\b/i,"cr"]];
const typeHint=s=>{for(const [r,t] of DTYPE_HINT)if(r.test(s||""))return t;return "";};
async function driveList(id){
  let out=[],tok="";
  do{
    const q=`'${id}' in parents and trashed=false`;
    const r=await (await gfetch(GD+"?pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=nextPageToken,files(id,name,mimeType,webViewLink,modifiedTime)&q="+encodeURIComponent(q)+(tok?"&pageToken="+tok:""))).json();
    out=out.concat(r.files||[]); tok=r.nextPageToken||"";
  }while(tok);
  return out;
}
function matchEvFolder(name,year){
  const k=strip(name).replace(/\d{4}/g," "), toks=k.split(/[^a-z0-9]+/).filter(t=>t.length>=3);
  let best=null,score=0;
  for(const ev of allEventNames()){
    if(year&&yearOf(ev)!==year)continue;
    const fk=strip(famOf(ev)), ft=fk.split(/[^a-z0-9]+/).filter(t=>t.length>=3);
    let s=ft.filter(t=>toks.some(x=>x.startsWith(t.slice(0,5))||t.startsWith(x.slice(0,5)))).length/Math.max(ft.length,1);
    if(fk.replace(/[^a-z0-9]/g,"")===k.replace(/[^a-z0-9]/g,""))s=2;
    if(s>score){score=s;best=ev;}
  }
  return score>=0.5?best:null;
}
let TREE=null;
async function scanTree(){
  const root=dcfg().rootId; if(!root)throw new Error("Choisissez d'abord le dossier du comité : « Choisir un dossier existant ».");
  const folders=[], files=[], q=[{id:root,path:[],depth:0}];
  while(q.length&&folders.length<500){
    const f=q.shift(); $("trProg").textContent=`Lecture du Drive : ${folders.length} dossier(s), ${files.length} fichier(s)…`;
    for(const x of await driveList(f.id)){
      if(x.mimeType==="application/vnd.google-apps.folder"){const n={id:x.id,name:x.name,path:f.path.concat(x.name),depth:f.depth+1,parent:f.id};folders.push(n);if(n.depth<5)q.push(n);}
      else files.push({id:x.id,n:x.name,u:x.webViewLink,m:x.mimeType,d:(x.modifiedTime||"").slice(0,10),folder:f.id});
    }
  }
  // proposition d'usage pour chaque dossier
  const byId=new Map(folders.map(f=>[f.id,f]));
  for(const f of folders){
    const yp=f.path.map(p=>(String(p).match(/(20\d\d)/)||[])[1]).filter(Boolean), y=yp.length?+yp[yp.length-1]:null;
    f.year=y;
    const par=byId.get(f.parent);
    if(/^\s*20\d\d\s*$/.test(f.name))f.use="annee";
    else if(/cerfa|re[cç]us?.?fisc/i.test(f.name))f.use="recus";
    else if(/logo/i.test(f.name))f.use="logos";
    else{const ev=matchEvFolder(f.name,y);f.use=ev?"ev:"+ev:par&&par.use&&par.use!=="annee"?"":"";}
  }
  // ordre d'affichage : chaque dossier suivi de ses sous-dossiers
  const kids=new Map(); for(const f of folders){if(!kids.has(f.parent))kids.set(f.parent,[]);kids.get(f.parent).push(f);}
  const ord=[], walk=id=>{for(const f of (kids.get(id)||[]).sort((x,z)=>x.name.localeCompare(z.name,"fr",{numeric:true}))){ord.push(f);walk(f.id);}}; walk(root);
  TREE={folders:ord,files,byId};
}
function useOf(f){
  // usage effectif : le sien, sinon celui du dossier parent le plus proche
  let x=f; while(x){if(x.use==="annee")return {use:"comite",f:x};if(x.use)return {use:x.use,f:x};x=TREE.byId.get(x.parent);}return null;
}
function renderTree(){
  const evs=allEventNames().sort((a,b)=>(yearOf(b)||0)-(yearOf(a)||0)||a.localeCompare(b,"fr"));
  const opt=f=>`<option value="">${f.depth>1?"· comme le dossier au-dessus":"· ignorer"}</option><option value="annee" ${f.use==="annee"?"selected":""}>Dossier d'une année</option><option value="recus" ${f.use==="recus"?"selected":""}>Reçus fiscaux (CERFA)</option><option value="logos" ${f.use==="logos"?"selected":""}>Logos des annonceurs</option><option value="comite" ${f.use==="comite"?"selected":""}>Documents du comité</option><option value="skip" ${f.use==="skip"?"selected":""}>Ne pas reprendre</option><optgroup label="Événement">${evs.map(e=>`<option value="ev:${esc(e)}" ${f.use==="ev:"+e?"selected":""}>${esc(e)}</option>`).join("")}</optgroup>`;
  const nf=id=>TREE.files.filter(x=>x.folder===id).length;
  $("trTable").innerHTML=`<thead><tr><th>Dossier du Drive</th><th class="r">Fichiers</th><th>Correspond à</th><th>Année</th></tr></thead><tbody>${TREE.folders.map((f,i)=>`<tr><td><span style="padding-left:${(f.depth-1)*16}px">${f.depth>1?"└ ":""}<a href="https://drive.google.com/drive/folders/${esc(f.id)}" target="_blank" rel="noopener">${esc(f.name)}</a></span></td><td class="r num small">${nf(f.id)||"·"}</td><td><select data-tru="${i}" aria-label="Usage de ${esc(f.name)}">${opt(f)}</select></td><td><input type="text" inputmode="numeric" data-try="${i}" value="${f.year||""}" style="width:64px" aria-label="Année"></td></tr>`).join("")||`<tr><td colspan="4" class="muted">Aucun sous-dossier.</td></tr>`}</tbody>`;
  treeSum();
}
function treeSum(){
  const c={ev:0,recus:0,logos:0,comite:0,skip:0};
  for(const x of TREE.files){const f=TREE.byId.get(x.folder), u=f?useOf(f):null; const k=!u||u.use==="skip"?"skip":u.use.startsWith("ev:")?"ev":u.use; c[k]++;}
  const known=knownFids();
  const dup=TREE.files.filter(x=>known.has(x.id)).length;
  $("trSum").innerHTML=`${TREE.folders.length} dossier(s), ${TREE.files.length} fichier(s) : <b>${c.ev}</b> rattaché(s) à un événement, <b>${c.recus}</b> reçu(s) fiscal(aux), <b>${c.logos}</b> logo(s), <b>${c.comite}</b> du comité, ${c.skip} non repris${dup?`, ${dup} déjà connu(s) de l'application`:""}.`;
}
function knownFids(){
  const s=new Set(S.documents.map(d=>d.fid).filter(Boolean));
  for(const e of S.ecr)for(const p of e.pieces||[])if(p.id)s.add(p.id);
  for(const a of S.annonceurs){if(a.logo&&a.logo.id)s.add(a.logo.id);for(const c of Object.values(a.encarts||{}))if(c&&c.recu&&c.recu.id)s.add(c.recu.id);}
  return s;
}
document.addEventListener("change",e=>{
  const t=e.target; if(!TREE)return;
  if(t.dataset.tru!=null){TREE.folders[+t.dataset.tru].use=t.value;treeSum();}
  else if(t.dataset.try!=null){TREE.folders[+t.dataset.try].year=parseInt(t.value)||null;}
});
$("gdTree").onclick=async()=>{
  try{
    await driveToken(); $("trTable").innerHTML=""; $("trSum").textContent=""; $("trProg").hidden=false; $("dlgTree").showModal();
    await scanTree(); $("trProg").hidden=true; renderTree();
  }catch(e){$("trProg").hidden=true;if($("dlgTree").open)$("dlgTree").close();flash(e.message||String(e),true);}
};
$("fTree").addEventListener("submit",async ev=>{
  ev.preventDefault(); if(!TREE)return;
  const root=dcfg().rootId, map={}, go=$("trGo");
  // 1. correspondances de dossiers : l'application rangera les nouveaux fichiers dedans
  for(const f of TREE.folders){
    const y=f.year;
    if(f.use==="annee"&&y)map[`${root}/${y}`]=f.id;
    else if(f.use==="recus")map[`${root}/${y||"*"}/Reçus fiscaux`]=f.id;
    else if(f.use==="logos")map[`${root}/Logos`]=f.id;
    else if(f.use==="comite"&&y)map[`${root}/${y}/Comité`]=f.id;
    else if(f.use&&f.use.startsWith("ev:")){const n=f.use.slice(3);map[`${root}/${yearOf(n)||y}/${n}`]=f.id;}
  }
  // 2. fichiers existants
  const known=knownFids(), ops=[], docs=[], d0=today(); let nR=0,nL=0,nD=0,noMatch=[];
  const ann=new Map();
  const getA=id=>{if(!ann.has(id))ann.set(id,JSON.parse(JSON.stringify(S.annonceurs.find(x=>x.id===id))));return ann.get(id);};
  if($("trFiles").checked){
    go.disabled=true;
    const list=TREE.files.filter(x=>!known.has(x.id));
    for(let i=0;i<list.length;i++){
      const x=list[i], f=TREE.byId.get(x.folder), u=f?useOf(f):null; if(!u||u.use==="skip")continue;
      const sub=[]; {let z=f;while(z&&z!==u.f){sub.unshift(z.name);z=TREE.byId.get(z.parent);}}
      const y=String(u.f.year||f.year||(x.n.match(/20\d\d/)||[])[0]||(x.d||d0).slice(0,4));
      const piece={n:x.n,u:x.u||`https://drive.google.com/file/d/${x.id}/view`,id:x.id,m:x.m,d:x.d||d0};
      if(u.use==="recus"&&/pdf/.test(x.m||"")){
        $("trSum").textContent=`Lecture des reçus : ${i+1} / ${list.length}…`;
        const info=await readCerfa(x.id), yy=+((x.n.match(/20\d\d/)||[])[0]||y);
        const a=matchAnn(x.n.replace(/\.pdf$/i,"").replace(/cerfa|encart|comite|bdb|recu|20\d\d/gi," "))||(info&&info.nom?matchAnn(info.nom):null);
        if(a){
          const A=getA(a.id), enc=A.encarts=A.encarts||{}, c=enc[yy]=enc[yy]||{montant:(info&&info.montant)||0,statut:"paye"};
          c.recu=Object.assign(piece,{t:"recu"}); if(info&&info.num)c.num=info.num; if(!c.cerfa||c.cerfa==="afaire")c.cerfa="mail";
          if(info)for(const k of ["forme","siren","adrNum","adrRue","adrCp","adrVille"])if(info[k]&&!A[k])A[k]=info[k];
          nR++; continue;
        }
        noMatch.push(x.n);
      }
      if(u.use==="logos"){const a=matchAnn(x.n.replace(/\.\w+$/,"").replace(/logo/gi," "));if(a){getA(a.id).logo=Object.assign(piece,{t:"logo"});nL++;continue;}}
      const evn=u.use.startsWith("ev:")?u.use.slice(3):"";
      docs.push({t:typeHint(x.n)||typeHint(sub.join(" "))||(u.use==="recus"?"recu":u.use==="logos"?"logo":"autre"),n:x.n,u:piece.u,m:x.m,fid:x.id,d:piece.d,annee:String(evn?yearOf(evn)||y:y),evenement:evn,par:S.user.nom,dossier:sub.join(" / ")});
      nD++;
    }
  }
  ann.forEach(a=>{const {id,...data}=a;ops.push({t:"set",col:"annonceurs",id,data});});
  docs.forEach(d=>ops.push({t:"set",col:"documents",id:store.newId("documents"),data:d}));
  const maxNum=Math.max(0,...[...ann.values()].flatMap(a=>Object.values(a.encarts||{}).map(c=>+(c&&c.num)||0)));
  const drive=Object.assign({},dcfg(),{folders:Object.assign({},dcfg().folders||{},map)});
  ops.push({t:"merge",col:"parametres",id:"general",data:Object.assign({drive},maxNum?{organisme:Object.assign({},P().organisme||{},{prochainRecu:Math.max(maxNum+1,+((P().organisme||{}).prochainRecu)||0)})}:{})});
  Object.assign(DRV.folders,map);
  const ok=await run(store.commit(ops,{action:"Documents",texte:`Arborescence Drive reprise : ${Object.keys(map).length} dossier(s) reliés, ${nD} document(s), ${nR} reçu(s) fiscal(aux), ${nL} logo(s)`}),
    `${Object.keys(map).length} dossier(s) reliés · ${nD} document(s) · ${nR} reçu(s) · ${nL} logo(s) repris.`);
  go.disabled=false;
  if(ok){$("dlgTree").close();TREE=null;if(noMatch.length)flash(`${noMatch.length} reçu(s) sans annonceur reconnu, gardés comme documents : ${noMatch.slice(0,5).join(", ")}${noMatch.length>5?"…":""}`);}
});


$("gdRootSet").onclick=async()=>{
  const v=$("gdRootUrl").value.trim(), id=(v.match(/folders\/([\w-]{10,})/)||v.match(/[?&]id=([\w-]{10,})/)||v.match(/^([\w-]{20,})$/)||[])[1];
  if(!id){flash("Collez le lien du dossier, tel qu'il s'affiche dans la barre d'adresse du Drive.",true);return;}
  try{
    const f=await (await gfetch(GD+"/"+id+"?supportsAllDrives=true&fields=id,name,mimeType")).json();
    if(f.mimeType!=="application/vnd.google-apps.folder")throw new Error("Ce lien n'est pas celui d'un dossier.");
    await run(store.commit([{t:"merge",col:"parametres",id:"general",data:{drive:Object.assign({},dcfg(),{rootId:f.id,rootName:f.name})}}],{action:"Réglages",texte:`Dossier Drive du comité : ${f.name}`}),`Dossier « ${f.name} » choisi.`);
    DRV.folders={}; $("gdRootUrl").value=""; renderDriveSettings();
  }catch(e){flash(e.message||String(e),true);}
};
/* ---------- v12d : fiche entreprise automatique (annuaire officiel des entreprises) ---------- */
const NJ={"1000":"Entrepreneur individuel","5202":"SNC","5306":"SCS","5308":"SCA","5385":"SELAFA","5410":"SARL nationale","5485":"SELARL","5498":"EURL","5499":"SARL","5505":"SA à participation ouvrière","5599":"SA","5699":"SA à directoire","5710":"SAS","5720":"SASU","5785":"SELAS","6220":"GIE","6316":"CUMA","6317":"Société coopérative agricole","6533":"GAEC","6534":"Groupement foncier agricole","6540":"SCI","6585":"Société civile de moyens","6588":"Société civile laitière","6589":"Société civile de moyens","6597":"Société civile d'exploitation agricole","6598":"EARL","6599":"Société civile","7210":"Commune","7229":"Collectivité territoriale","7348":"Communauté de communes","9220":"Association déclarée","9221":"Association déclarée d'insertion","9300":"Fondation"};
const VOIE={RUE:"Rue",AV:"Avenue",BD:"Boulevard",CHE:"Chemin",RTE:"Route",PL:"Place",IMP:"Impasse",ALL:"Allée",LD:"Lieu-dit",QUA:"Quartier",CRS:"Cours",FG:"Faubourg",LOT:"Lotissement",SQ:"Square",PRO:"Promenade",HAM:"Hameau",VOIE:"Voie",ZA:"ZA",ZI:"ZI",ZAC:"ZAC",RPT:"Rond-point",CHS:"Chaussée",PASS:"Passage",SEN:"Sentier",TRA:"Traverse",QU:"Quai",CAR:"Carrefour",RES:"Résidence",DOM:"Domaine",MTE:"Montée",VC:"Voie communale"};
const ENT_API="https://recherche-entreprises.api.gouv.fr/search";
async function entSearch(q,n){
  const clean=String(q||"").trim(); if(clean.length<2)return [];
  const r=await fetch(`${ENT_API}?q=${encodeURIComponent(clean)}&per_page=${n||10}&page=1`);
  if(r.status===429){await new Promise(z=>setTimeout(z,1200));return entSearch(q,n);}
  if(!r.ok)throw new Error("Annuaire des entreprises indisponible ("+r.status+").");
  const j=await r.json();
  return (j.results||[]).map(x=>{
    const s=x.siege||{}, voie=[s.indice_repetition,VOIE[s.type_voie]||s.type_voie||"",s.libelle_voie||""].filter(Boolean).join(" ").replace(/\s+/g," ").trim();
    return {siren:x.siren,nom:x.nom_complet||x.nom_raison_sociale||"",legal:x.nom_raison_sociale||x.nom_complet||"",forme:NJ[x.nature_juridique]||(x.nature_juridique?"Forme "+x.nature_juridique:""),
      adrNum:s.numero_voie||"",adrRue:[voie,s.complement_adresse&&!voie?s.complement_adresse:""].filter(Boolean).join(" ")||s.complement_adresse||"",adrCp:s.code_postal||"",adrVille:s.libelle_commune||"",
      ferme:x.etat_administratif==="C",naf:x.activite_principale||"",adresse:s.adresse||""};
  });
}
function entRank(list,nom){
  // la Haute-Ariège et alentours d'abord, entreprises actives d'abord, nom le plus proche
  const k=annKey(nom);
  const sc=e=>(e.ferme?-100:0)+(/^09/.test(e.adrCp)?30:/^(11|31)/.test(e.adrCp)?12:0)+(annKey(e.nom)===k||annKey(e.legal)===k?40:annKey(e.nom).includes(k)||k.includes(annKey(e.nom))?15:0);
  return list.map(e=>Object.assign(e,{score:sc(e)})).sort((a,b)=>b.score-a.score);
}
function entFill(e){
  $("anSoc").open=true;
  $("anForme").value=e.forme; $("anSiren").value=e.siren; $("anNum").value=e.adrNum; $("anRue").value=e.adrRue; $("anCp").value=e.adrCp; $("anVille").value=e.adrVille;
  $("anNomLegal").value=annKey(e.legal)!==annKey($("anNom").value)?e.legal:"";
  if(!$("anNom").value.trim())$("anNom").value=e.nom;
  $("anEnt").hidden=true;
  flash(`Fiche complétée : ${e.nom}, SIREN ${e.siren}.`);
}
let ENTR=[];
async function entLookup(){
  const q=$("anSiren").value.replace(/\s+/g,"")||$("anNom").value.trim();
  const box=$("anEnt"); box.hidden=false;
  if(!q){box.innerHTML=`<span class="small muted">Saisissez d'abord le nom ou le SIREN.</span>`;return;}
  box.innerHTML=`<span class="small muted">Recherche dans l'annuaire des entreprises…</span>`;
  try{
    ENTR=entRank(await entSearch(q,10),$("anNom").value);
    box.innerHTML=ENTR.length?`<div class="small muted">Choisissez l'entreprise (annuaire officiel des entreprises) :</div>`+ENTR.slice(0,8).map((e,i)=>`<button type="button" class="entr" data-entr="${i}"><b>${esc(e.nom)}</b>${e.ferme?` <span class="pill bad">fermée</span>`:""}<span class="small muted">${esc(e.forme)} · SIREN ${esc(e.siren)}</span><span class="small">${esc([e.adrNum,e.adrRue].filter(Boolean).join(" "))}, ${esc(e.adrCp)} ${esc(e.adrVille)}</span></button>`).join(""):`<span class="small muted">Aucune entreprise trouvée pour « ${esc(q)} ». Essayez un autre nom ou le SIREN.</span>`;
  }catch(e){box.innerHTML=`<span class="small neg">${esc(e.message||String(e))}</span>`;}
}
$("anFind").onclick=entLookup;
document.addEventListener("click",e=>{const t=e.target.closest("[data-entr]");if(t)entFill(ENTR[+t.dataset.entr]);});
{const _o=openAnn;openAnn=function(id){_o(id);$("anEnt").hidden=true;$("anEnt").innerHTML="";$("anNomLegal").value=(aEditing&&aEditing.nomLegal)||"";$("anSoc").open=!!(aEditing&&aEditing.siren);};}

/* complétion de toutes les fiches sans SIREN */
let EFILL=null;
$("aFill").onclick=async()=>{
  const l=S.annonceurs.filter(a=>!a.siren).sort((x,z)=>String(x.nom).localeCompare(String(z.nom),"fr"));
  if(!l.length){flash("Toutes les fiches ont déjà un SIREN.");return;}
  EFILL=[]; $("efTable").innerHTML=""; $("efProg").hidden=false; $("dlgEF").showModal();
  for(let i=0;i<l.length;i++){
    if(!$("dlgEF").open)return;
    $("efProg").textContent=`Recherche ${i+1} / ${l.length} : ${l[i].nom}…`;
    const q=l[i].nom.replace(/\s[-–]\s.*$/,"").replace(/\(.*?\)/g,"").trim()||l[i].nom;
    let res=[]; try{res=entRank(await entSearch(q,8),q);}catch(e){}
    const best=res[0], gap=best?best.score-(res[1]?res[1].score:0):0, sure=best&&!best.ferme&&best.score>=40&&(best.score>=70||gap>=25);
    EFILL.push({a:l[i],res,pick:sure?0:-1});
    await new Promise(z=>setTimeout(z,160));   // l'annuaire limite le nombre de demandes par seconde
  }
  $("efProg").hidden=true; renderEF();
};
function renderEF(){
  $("efTable").innerHTML=`<thead><tr><th>Annonceur</th><th>Entreprise trouvée</th><th>Adresse</th></tr></thead><tbody>${EFILL.map((r,i)=>{const e=r.res[r.pick];return `<tr><td><b>${esc(r.a.nom)}</b></td><td><select data-efp="${i}" aria-label="Entreprise pour ${esc(r.a.nom)}"><option value="-1">· ne pas compléter</option>${r.res.slice(0,6).map((e,j)=>`<option value="${j}" ${j===r.pick?"selected":""}>${esc(e.nom)} · ${esc(e.adrCp)} ${esc(e.adrVille)}${e.ferme?" (fermée)":""}</option>`).join("")}</select></td><td class="small">${e?`${esc(e.forme)} · ${esc(e.siren)}<br>${esc([e.adrNum,e.adrRue].filter(Boolean).join(" "))}, ${esc(e.adrCp)} ${esc(e.adrVille)}`:r.res.length?`<span class="muted">${r.res.length} proposition(s), à choisir</span>`:`<span class="muted">rien trouvé</span>`}</td></tr>`;}).join("")}</tbody>`;
  const n=EFILL.filter(r=>r.pick>=0).length;
  $("efSum").textContent=`${n} fiche(s) seront complétées sur ${EFILL.length}. Les propositions sûres sont présélectionnées ; vérifiez les autres.`;
}
document.addEventListener("change",e=>{const t=e.target;if(t.dataset.efp!=null&&EFILL){EFILL[+t.dataset.efp].pick=+t.value;renderEF();}});
$("fEF").addEventListener("submit",async ev=>{
  ev.preventDefault(); if(!EFILL)return;
  const ops=[];
  for(const r of EFILL){const e=r.res[r.pick];if(!e)continue;
    const data={forme:e.forme,siren:e.siren,adrNum:e.adrNum,adrRue:e.adrRue,adrCp:e.adrCp,adrVille:e.adrVille};
    if(annKey(e.legal)!==annKey(r.a.nom))data.nomLegal=e.legal;
    ops.push({t:"update",col:"annonceurs",id:r.a.id,data});}
  if(!ops.length){$("dlgEF").close();return;}
  if(await run(store.commit(ops,{action:"Encarts",texte:`${ops.length} fiche(s) annonceur complétée(s) depuis l'annuaire des entreprises`}),`${ops.length} fiche(s) complétée(s).`)){$("dlgEF").close();EFILL=null;}
});
/* ================= v13 : accès, notifications, connexions ================= */
const FONCTIONS=["Président","Vice-président","Trésorier","Trésorier adjoint","Secrétaire","Secrétaire adjoint","Membre du bureau","Bénévole"];
const DOMAINES=[["compta","Comptes","opérations, budgets, événements, caisse, réglages"],["stock","Stock et buvette","articles, réceptions, inventaires, prix"],["encarts","Encarts","annonceurs, reçus fiscaux"],["docs","Documents","factures, devis, contrats"]];
const NIVEAUX={admin:"Administrateur",tresorier:"Trésorier (tout en écriture)",bureau:"Droits choisis"};
function droitsTxt(m){
  const d=droitsOf(m)||{}; if(m.role==="admin")return `<span class="pill good">Administrateur</span>`;
  if(m.role==="tresorier")return `<span class="pill good">Tout en écriture</span>`;
  const w=DOMAINES.filter(([k])=>d[k]==="w").map(([,l])=>l);
  return w.length?`<span class="pill warn">Écriture : ${esc(w.join(", "))}</span>`:`<span class="pill neutral">Lecture seule</span>`;
}
const lastCx=uid=>S.connexions.find(c=>c.uid===uid&&c.ev!=="déconnexion");
function renderAcces(){
  if(!isAdmin())return;
  if(DEMO){$("dTable").innerHTML=`<tbody><tr><td class="muted">La gestion des accès s'active une fois la connexion configurée.</td></tr></tbody>`;$("mTable").innerHTML="";$("cxTable").innerHTML="";return;}
  $("dTable").innerHTML=`<thead><tr><th>Nom</th><th>E-mail</th><th>Demandé le</th><th></th></tr></thead><tbody>`+(S.demandes.length?S.demandes.map(d=>`<tr><td>${esc(d.nom||"")}</td><td>${esc(d.email||"")}</td><td class="small num">${esc(tsText(d.at))}</td><td><button type="button" class="mini primary" data-dok="${esc(d.id)}">Accepter</button><button type="button" class="mini" data-no="${esc(d.id)}">Refuser</button></td></tr>`).join(""):`<tr><td colspan="4" class="muted">Aucune demande en attente. Un nouveau membre ouvre l'application et clique sur « Créer mon compte » ; vous êtes prévenu${(P2().notifUrl)?" par mail":""} et la demande apparaît ici.</td></tr>`)+`</tbody>`;
  const ms=S.membres.slice().sort((a,b)=>(a.role==="admin"?0:1)-(b.role==="admin"?0:1)||String(a.nom).localeCompare(String(b.nom),"fr"));
  const full=m=>m.role==="admin"||m.role==="tresorier", lim=ms.filter(m=>!full(m));
  $("mLim").hidden=!lim.length; $("mLim").innerHTML=lim.length?`${lim.length} compte(s) ont encore des droits limités (ancienne gestion des droits). <button type="button" class="mini primary" data-mallfull="1">Donner l'accès complet à tous</button>`:"";
  $("mTable").innerHTML=`<thead><tr><th>Nom</th><th>Accès</th><th>Dernière connexion</th><th></th></tr></thead><tbody>`+ms.map(m=>{const self=m.id===S.user.uid, c=lastCx(m.id);
    return `<tr><td><b>${esc(m.nom||"")}</b>${self?` <span class="muted small">(vous)</span>`:""}<div class="small muted">${esc(m.email||"")}${m.fonction?" · "+esc(m.fonction):""}</div></td>
      <td>${m.role==="admin"?`<span class="pill good">Complet · valide les demandes</span>`:full(m)?`<span class="pill good">Complet</span>`:`<span class="pill warn">Limité</span>`}</td>
      <td class="small num">${c?esc(tsText(c.at)):"·"}</td>
      <td>${self?"":`${full(m)?"":`<button type="button" class="mini primary" data-mfull="${esc(m.id)}">Accès complet</button>`}<button type="button" class="mini danger" data-rm="${esc(m.id)}">Retirer l'accès</button>`}</td></tr>`;}).join("")+`</tbody>`;
  $("nfUrl").value=P2().notifUrl||"";
  renderCx();
}
let cxF="";
function renderCx(){
  const who=[...new Set(S.connexions.map(c=>c.nom||c.email).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr"));
  if(cxF&&!who.includes(cxF))cxF="";
  $("cxWho").innerHTML=`<option value="">Tout le monde</option>`+who.map(w=>`<option ${w===cxF?"selected":""}>${esc(w)}</option>`).join("");
  const ls=S.connexions.filter(c=>!cxF||(c.nom||c.email)===cxF).slice(0,300);
  $("cxTable").innerHTML=`<thead><tr><th>Quand</th><th>Qui</th><th>Événement</th><th>Appareil</th></tr></thead><tbody>${ls.map(c=>`<tr><td class="small num">${esc(tsText(c.at))}</td><td class="small"><b>${esc(c.nom||"")}</b> <span class="muted">${esc(c.email||"")}</span></td><td><span class="pill ${c.ev==="connexion"?"good":c.ev==="demande d'accès"?"warn":c.ev==="déconnexion"?"neutral":"neutral"}">${esc(c.ev||"")}</span>${c.statut?` <span class="small muted">${esc(c.statut)}</span>`:""}</td><td class="small muted">${esc(c.ua||"")}</td></tr>`).join("")||`<tr><td colspan="4" class="muted">Aucune connexion enregistrée pour l'instant.</td></tr>`}</tbody>`;
}
$("cxWho").addEventListener("change",e=>{cxF=e.target.value;renderCx();});

/* ---------- fiche d'accès d'un membre ---------- */
let MEDIT=null;
function openMembre(src){
  // src : {id, nom, email, demande:bool, role, fonction, droits}
  MEDIT=src;
  $("mTitle").textContent=src.demande?"Valider l'accès":"Droits du membre";
  $("mNom").value=src.nom||""; $("mMail").value=src.email||"";
  $("mFonction").innerHTML=`<option value="">·</option>`+FONCTIONS.map(f=>`<option ${f===src.fonction?"selected":""}>${f}</option>`).join("");
  const lvl=src.role==="admin"?"admin":src.role==="tresorier"?"tresorier":"bureau";
  document.querySelectorAll('[name="mLvl"]').forEach(r=>r.checked=r.value===lvl);
  const d=droitsOf(Object.assign({role:"bureau"},src.role==="admin"||src.role==="tresorier"?{}:src));
  $("mDroits").innerHTML=DOMAINES.map(([k,l,h])=>`<div class="drow" style="justify-content:space-between"><span><b>${l}</b><span class="small muted"> · ${h}</span></span><span class="seg" role="radiogroup" aria-label="${l}"><label><input type="radio" name="md-${k}" value="r" ${d[k]!=="w"?"checked":""}> Lecture</label><label><input type="radio" name="md-${k}" value="w" ${d[k]==="w"?"checked":""}> Écriture</label></span></div>`).join("");
  mLvlSync(); $("mErr").hidden=true; $("dlgM").showModal();
}
function mLvlSync(){const v=(document.querySelector('[name="mLvl"]:checked')||{}).value;$("mDroits").hidden=v!=="bureau";}
document.addEventListener("change",e=>{if(e.target.name==="mLvl")mLvlSync();});
$("mFonction").addEventListener("change",e=>{
  // proposition : président et trésorier en écriture complète, les autres en lecture
  if(!MEDIT||!MEDIT.demande)return;
  const f=e.target.value, lvl=/^Trésorier/.test(f)?"tresorier":"bureau";
  document.querySelectorAll('[name="mLvl"]').forEach(r=>r.checked=r.value===lvl); mLvlSync();
});
$("fM").addEventListener("submit",async ev=>{
  ev.preventDefault(); const m=MEDIT; if(!m)return;
  const lvl=(document.querySelector('[name="mLvl"]:checked')||{}).value||"bureau";
  const droits={}; for(const [k] of DOMAINES)droits[k]=(document.querySelector(`[name="md-${k}"]:checked`)||{}).value||"r";
  const data={email:m.email||"",nom:$("mNom").value.trim()||m.nom||m.email||"",fonction:$("mFonction").value,role:lvl,droits:lvl==="bureau"?droits:{compta:"w",stock:"w",encarts:"w",docs:"w"}};
  if(m.demande)Object.assign(data,{at:store.now(),validePar:S.user.nom});
  const ops=[{t:"set",col:"membres",id:m.id,data:Object.assign({},m.demande?{}:annData(S.membres.find(x=>x.id===m.id)||{}),data)}];
  if(m.demande)ops.push({t:"delete",col:"demandes",id:m.id});
  const desc=`${data.nom}${data.fonction?" ("+data.fonction+")":""} : ${lvl==="bureau"?DOMAINES.map(([k,l])=>`${l} ${droits[k]==="w"?"écriture":"lecture"}`).join(", "):NIVEAUX[lvl]}`;
  if(await run(store.commit(ops,{action:"Accès",texte:(m.demande?"Accès validé · ":"Droits modifiés · ")+desc}),m.demande?"Accès validé.":"Droits enregistrés.")){$("dlgM").close();MEDIT=null;}
});
// v19.1 : un seul niveau d'accès (complet) ; seul l'administrateur valide les demandes
const FULL={compta:"w",stock:"w",encarts:"w",docs:"w"};
document.addEventListener("click",async e=>{
  let t;
  if((t=e.target.closest("[data-dok]"))&&isAdmin()){const d=S.demandes.find(x=>x.id===t.dataset.dok);if(!d)return;
    const data={email:d.email||"",nom:d.nom||d.email||"",fonction:"",role:"tresorier",droits:FULL,at:store.now(),validePar:S.user.nom};
    await run(store.commit([{t:"set",col:"membres",id:d.id,data},{t:"delete",col:"demandes",id:d.id}],{action:"Accès",texte:`Accès accepté · ${data.nom}`}),`${data.nom} a maintenant accès à l'application.`);return;}
  if((t=e.target.closest("[data-mfull]"))&&isAdmin()){const m=S.membres.find(x=>x.id===t.dataset.mfull);if(!m)return;
    await run(store.commit([{t:"update",col:"membres",id:m.id,data:{role:"tresorier",droits:FULL}}],{action:"Accès",texte:`Accès complet · ${m.nom||m.email}`}),"Accès complet donné.");return;}
  if((t=e.target.closest("[data-mallfull]"))&&isAdmin()){const L=S.membres.filter(m=>m.role!=="admin"&&m.role!=="tresorier");if(!L.length)return;
    if(!await ask(`Donner l'accès complet à ${L.map(m=>m.nom||m.email).join(", ")} ?`,"Donner l'accès complet"))return;
    await run(store.commit(L.map(m=>({t:"update",col:"membres",id:m.id,data:{role:"tresorier",droits:FULL}})),{action:"Accès",texte:`Accès complet · ${L.map(m=>m.nom||m.email).join(", ")}`}),"Accès complet donné à tous.");return;}
});
document.addEventListener("click",e=>{
  let t;
  if((t=e.target.closest("[data-dval]"))){const d=S.demandes.find(x=>x.id===t.dataset.dval);if(d)openMembre({id:d.id,nom:d.nom,email:d.email,demande:true,role:"bureau"});}
  else if((t=e.target.closest("[data-medit]"))){const m=S.membres.find(x=>x.id===t.dataset.medit);if(m)openMembre(Object.assign({},m));}
});

/* ---------- notification de l'administrateur ---------- */
const P2=()=>(S.publicCfg||{});
$("nfSave").onclick=async()=>{
  const u=$("nfUrl").value.trim();
  if(u&&!/^https:\/\/script\.google(usercontent)?\.com\//.test(u)&&!/^https:\/\//.test(u)){flash("Collez l'adresse https:// du script de notification.",true);return;}
  if(await run(store.commit([{t:"merge",col:"public",id:"config",data:{notifUrl:u}}],{action:"Réglages",texte:u?"Notification des demandes d'accès par mail activée":"Notification des demandes d'accès désactivée"}),"Enregistré.")){S.publicCfg=Object.assign({},S.publicCfg,{notifUrl:u});}
};
$("nfTest").onclick=async()=>{
  const u=$("nfUrl").value.trim()||P2().notifUrl; if(!u){flash("Collez d'abord l'adresse du script.",true);return;}
  await notifyAdmin(u,"Test de notification – Cahier des comptes",`Ceci est un test envoyé par ${S.user.nom} depuis le cahier des comptes.\n\n${location.origin+location.pathname}#reglages`);
  flash("Test envoyé : vérifiez la boîte mail de l'administrateur (et les indésirables).");
};

$("jWho").addEventListener("change",renderJournal); $("jAct").addEventListener("change",renderJournal); $("jQ").addEventListener("input",renderJournal);

/* ---------- version de l'application ---------- */

/* ================= v19.6 : achats et consommation, fiche article ================= */
// Achats = réceptions de stock (lues sur les tickets et factures), prix TTC payés
function achatRows(){
  const ix=coSupplierIndex(), A=new Map(S.articles.map(a=>[a.id,a]));
  return S.mouvements.filter(m=>m.type==="entree"&&+m.qte>0).map(m=>{
    const f=String(m.fournisseur||"").replace(/\s+/g," ").trim(), k=f?strip(f):"~", a=A.get(m.article);
    return {m,a,art:m.article,nom:a?a.nom:(m.articleNom||"?"),cat:a?a.categorie||"":"",date:String(m.date||""),q:+m.qte||0,pu:+m.pu||0,val:round2((+m.qte||0)*(+m.pu||0)),fk:k,fl:f?(ix.label.get(k)||f):"Magasin non précisé",ev:m.evenement?eventKey(m.evenement).parent:"",ecr:m.ecriture||""};
  }).sort((x,y)=>x.date.localeCompare(y.date));
}
const dayDiff=(a,b)=>(Date.parse(a)-Date.parse(b))/864e5;
// prix d'il y a environ un an (achat le plus proche de « dernier achat − 365 j », au moins 300 j avant)
function priceTrend(rows){
  const p=rows.filter(r=>r.pu>0); if(p.length<2)return null;
  const last=p[p.length-1], old=p.filter(r=>dayDiff(last.date,r.date)>=300);
  if(!old.length)return null;
  const o=old.reduce((b,r)=>Math.abs(dayDiff(last.date,r.date)-365)<Math.abs(dayDiff(last.date,b.date)-365)?r:b);
  return {avant:o.pu,apres:last.pu,d:o.pu?(last.pu-o.pu)/o.pu:0,de:o.date,a:last.date};
}
const convivesOf=n=>{const z=resaTot(resaOf(n));return (+z.ad||0)+(+z.en||0);};
const median=v=>{if(!v.length)return null;const s=v.slice().sort((a,b)=>a-b),i=s.length>>1;return s.length%2?s[i]:(s[i-1]+s[i])/2;};
let ACH={an:"",ev:"",cat:"",mag:""};
function renderAchats(){
  const all=achatRows(), years=[...new Set(all.map(r=>r.date.slice(0,4)).filter(Boolean))].sort().reverse();
  if(ACH.an===""&&years.length)ACH.an=years[0];
  const sel=(id,first,vals,cur,lbl)=>{$(id).innerHTML=`<option value="">${first}</option>`+vals.map(v=>`<option value="${esc(v[0])}" ${v[0]===cur?"selected":""}>${esc(v[1])}</option>`).join("");};
  sel("acAn","Toutes les années",years.map(y=>[y,y]),ACH.an);
  sel("acEv","Tous les événements",[...new Set(all.map(r=>r.ev).filter(Boolean))].sort().map(n=>[n,n]),ACH.ev);
  sel("acCat","Toutes les catégories",[...new Set(all.map(r=>r.cat).filter(Boolean))].sort().map(c=>[c,c]),ACH.cat);
  const mags=new Map(all.map(r=>[r.fk,r.fl])); sel("acMag","Tous les magasins",[...mags].sort((a,b)=>a[1].localeCompare(b[1],"fr")),ACH.mag);
  const rs=all.filter(r=>(!ACH.an||r.date.startsWith(ACH.an))&&(!ACH.ev||r.ev===ACH.ev)&&(!ACH.cat||r.cat===ACH.cat)&&(!ACH.mag||r.fk===ACH.mag));
  const tot=sumOf(rs,r=>r.val), docs=new Set(rs.map(r=>r.ecr).filter(Boolean));
  // boissons par convive : événements filtrés ayant des convives
  const evs=[...new Set(rs.map(r=>r.ev).filter(Boolean))].filter(n=>convivesOf(n)>0);
  const bois=sumOf(rs.filter(r=>evs.includes(r.ev)&&/boisson/i.test(r.cat)),r=>r.val), conv=sumOf(evs,convivesOf);
  // évolution des prix : médiane des articles achetés il y a un an et récemment
  const byArt=new Map(); for(const r of all){if(ACH.cat&&r.cat!==ACH.cat)continue;if(ACH.mag&&r.fk!==ACH.mag)continue;(byArt.get(r.art)||byArt.set(r.art,[]).get(r.art)).push(r);}
  const trends=[...byArt].map(([id,l])=>({id,nom:l[0].nom,t:priceTrend(l)})).filter(x=>x.t);
  const med=median(trends.map(x=>x.t.d));
  $("acTiles").innerHTML=`
    <div class="tile acc"><h3>Dépensé en achats</h3><div class="v">${fm(tot)}</div><div class="s">${rs.length} ligne(s) d'articles</div></div>
    <div class="tile"><h3>Tickets et factures détaillés</h3><div class="v">${docs.size}</div><div class="s">rattachés à une opération du cahier</div></div>
    <div class="tile"><h3>Boissons par convive</h3><div class="v">${conv?fm(bois/conv):"·"}</div><div class="s">${conv?`${evs.length} événement(s), ${conv} convives`:"réservations à relier"}</div></div>
    <div class="tile"><h3>Évolution des prix sur 1 an</h3><div class="v ${med==null?"muted":med>0.005?"neg":med<-0.005?"pos":""}">${med==null?"·":(med>0?"+":"")+pct(med)}</div><div class="s">${trends.length?`médiane de ${trends.length} article(s)`:"il faut un an d'achats"}</div></div>`;
  // dépenses par magasin
  const bm=new Map(); for(const r of rs){const x=bm.get(r.fk)||{l:r.fl,v:0,n:new Set()};x.v+=r.val;x.n.add(r.ecr||r.date);bm.set(r.fk,x);}
  $("acMags").innerHTML=`<thead><tr><th>Magasin</th><th class="r">Montant</th><th class="r">Part</th><th class="r">Achats</th></tr></thead><tbody>${[...bm.values()].sort((a,b)=>b.v-a.v).map(x=>`<tr><td>${esc(x.l)}</td><td class="r num">${fm(x.v)}</td><td class="r num">${tot?pct(x.v/tot):"·"}</td><td class="r num">${x.n.size}</td></tr>`).join("")||`<tr><td colspan="4" class="muted">Aucun achat sur cette période.</td></tr>`}</tbody>`;
  // prix qui augmentent
  const up=trends.filter(x=>x.t.d>0.005).sort((a,b)=>b.t.d-a.t.d).slice(0,10);
  $("acUp").innerHTML=`<thead><tr><th>Article</th><th class="r">Avant</th><th class="r">Maintenant</th><th class="r">Écart</th></tr></thead><tbody>${up.map(x=>`<tr><td><button type="button" class="link" data-artfi="${esc(x.id)}">${esc(x.nom)}</button></td><td class="r num">${fm(x.t.avant)}<div class="small muted">${fdate(x.t.de)}</div></td><td class="r num">${fm(x.t.apres)}<div class="small muted">${fdate(x.t.a)}</div></td><td class="r num neg">+${pct(x.t.d)}</td></tr>`).join("")||`<tr><td colspan="4" class="muted">Aucune hausse repérée (il faut des achats du même article à un an d'écart).</td></tr>`}</tbody>`;
  // meilleur magasin par article : dernier prix dans chaque magasin, économie sur les quantités des 12 derniers mois
  const best=[]; const y1=new Date(Date.now()-365*864e5).toISOString().slice(0,10);
  for(const [id,l] of byArt){
    const last=new Map(); for(const r of l)if(r.pu>0&&r.fk!=="~")last.set(r.fk,r);
    if(last.size<2)continue;
    const c=[...last.values()].sort((a,b)=>a.pu-b.pu)[0];
    const eco=sumOf(l.filter(r=>r.date>=y1&&r.fk!==c.fk&&r.pu>c.pu),r=>(r.pu-c.pu)*r.q);
    best.push({id,nom:l[0].nom,c,eco,n:last.size});
  }
  best.sort((a,b)=>b.eco-a.eco);
  $("acBest").innerHTML=`<thead><tr><th>Article</th><th>Moins cher chez</th><th class="r">Dernier prix</th><th class="r">Économie possible</th></tr></thead><tbody>${best.slice(0,10).map(x=>`<tr><td><button type="button" class="link" data-artfi="${esc(x.id)}">${esc(x.nom)}</button><div class="small muted">acheté dans ${x.n} magasins</div></td><td>${esc(x.c.fl)}</td><td class="r num">${fm(x.c.pu)}</td><td class="r num">${x.eco>0.005?fm(x.eco)+" / an":"·"}</td></tr>`).join("")||`<tr><td colspan="4" class="muted">Aucun article acheté dans deux magasins différents.</td></tr>`}</tbody>`;
  // achats par convive d'une édition à l'autre (familles d'événements)
  const fams=new Map(); for(const r of all){if(!r.ev||(ACH.cat&&r.cat!==ACH.cat))continue;const f=famOf(r.ev);const g=fams.get(f)||new Map();g.set(r.ev,(g.get(r.ev)||0)+r.val);fams.set(f,g);}
  const famRows=[...fams].map(([f,g])=>{const eds=[...g].map(([n,v])=>({n,y:yearOf(n)||0,v,c:convivesOf(n)})).sort((a,b)=>a.y-b.y).slice(-2);return {f,eds};}).filter(x=>x.eds.length);
  $("acConv").innerHTML=`<thead><tr><th>Événement</th><th class="r">Édition précédente</th><th class="r">Dernière édition</th><th class="r">Écart</th></tr></thead><tbody>${famRows.map(({f,eds})=>{const pc=e=>e&&e.c?e.v/e.c:null, a=eds.length>1?eds[0]:null, z=eds[eds.length-1], pa=pc(a), pz=pc(z);
    const cell=(e,p)=>e?`${p!=null?fm(p)+" / convive":"·"}<div class="small muted">${esc(e.n)} · ${fm(e.v)}${e.c?` · ${e.c} convives`:""}</div>`:"·";
    return `<tr><td>${esc(f)}</td><td class="r num">${cell(a,pa)}</td><td class="r num">${cell(z,pz)}</td><td class="r num ${pa&&pz?(pz>pa?"neg":"pos"):""}">${pa&&pz?(pz>pa?"+":"")+pct((pz-pa)/pa):"·"}</td></tr>`;}).join("")||`<tr><td colspan="4" class="muted">Aucun achat rattaché à un événement.</td></tr>`}</tbody>`;
}
["acAn","acEv","acCat","acMag"].forEach(id=>$(id).addEventListener("change",e=>{ACH[{acAn:"an",acEv:"ev",acCat:"cat",acMag:"mag"}[id]]=e.target.value;renderAchats();}));

// fiche article
let AF=null;
function openArtFiche(id){
  const a=S.articles.find(x=>x.id===id); if(!a)return; AF=id;
  const rs=achatRows().filter(r=>r.art===id), s=stockState().get(id)||{qty:0}, last=rs.filter(r=>r.pu>0).pop(), t=priceTrend(rs);
  const eans=Object.entries(P().ticketMap||{}).filter(([k,v])=>v===id&&k.startsWith("ean:")).map(([k])=>k.slice(4));
  const four=coFourOf(a), y=today().slice(0,4);
  const evs=[...new Set(S.mouvements.filter(m=>m.article===id&&m.evenement).map(m=>eventKey(m.evenement).parent))].sort((p,q)=>(yearOf(q)||0)-(yearOf(p)||0)||p.localeCompare(q));
  const cons=evs.map(n=>{const c=consoOf(n).get(id), ach=(achatsOf(n).get(id)||{conso:0}).conso, cv=convivesOf(n), est=S.mouvements.some(m=>m.article===id&&m.estime&&m.evenement&&eventKey(m.evenement).parent===n);return {n,c:c?Math.max(0,c.conso):0,ach,cv,est};});
  const consY=sumOf(cons.filter(x=>String(yearOf(x.n)||"")===y),x=>x.c), nY=cons.filter(x=>String(yearOf(x.n)||"")===y&&x.c>0).length;
  const prevOf=n=>{const f=famOf(n),yy=yearOf(n)||0;return cons.filter(x=>famOf(x.n)===f&&(yearOf(x.n)||0)<yy).sort((p,q)=>(yearOf(q.n)||0)-(yearOf(p.n)||0))[0];};
  const pu=last?last.pu:(+a.prixAchat||0);
  const docOf=r=>{const e=r.ecr&&S.ecr.concat(S.aregler).find(z=>z.id===r.ecr);const pc=e&&(e.pieces||[])[0];return pc?`<a href="${esc(pc.u)}" target="_blank" rel="noopener">${esc((pc.n||"Justificatif").slice(0,28))}</a>`:e?`<span class="small muted">${esc((e.designation||"").slice(0,30))}</span>`:"·";};
  const mags=new Map(); for(const r of rs){if(!(r.pu>0))continue;const x=mags.get(r.fk)||{l:r.fl,last:0,sum:0,q:0,n:0};x.last=r.pu;x.sum+=r.val;x.q+=r.q;x.n++;mags.set(r.fk,x);}
  $("afBody").innerHTML=`<div class="row between"><div><h2 style="margin:0">${esc(a.nom)}</h2><div class="small muted">${[a.categorie,four&&"acheté chez "+four,+a.colisage>1&&"par "+qfmt(a.colisage),eans.length&&"code-barres "+eans.join(", ")].filter(Boolean).map(esc).join(" · ")}</div></div>${canStock()?`<button type="button" class="mini" data-artmv="${esc(id)}">Mouvement</button> <button type="button" class="mini" data-arted="${esc(id)}">Modifier l'article</button>`:""}</div>
    <div class="tiles">
      <div class="tile acc"><h3>En réserve</h3><div class="v">${qfmt(s.qty)} <span class="small">${esc(a.unite||"")}</span></div><div class="s">${s.cnt?"compté le "+fdate(s.cnt)+(s.since?", calculé depuis":""):"jamais compté : calculé"}${+a.seuil?" · seuil "+qfmt(a.seuil):""}</div></div>
      <div class="tile"><h3>Dernier prix payé</h3><div class="v">${last?fm(last.pu):"·"}</div><div class="s">${last?`${esc(last.fl)} · ${fdate(last.date)}`:"aucun achat enregistré"}</div></div>
      <div class="tile"><h3>Évolution sur 1 an</h3><div class="v ${t?(t.d>0.005?"neg":t.d<-0.005?"pos":""):"muted"}">${t?(t.d>0?"+":"")+pct(t.d):"·"}</div><div class="s">${rs.length?"prix moyen "+fm(sumOf(rs,r=>r.val)/(sumOf(rs,r=>r.q)||1)):"·"}</div></div>
      <div class="tile"><h3>Consommé en ${y}</h3><div class="v">${qfmt(consY)}</div><div class="s">sur ${nY} événement(s)${cons.some(x=>x.est)?" · estimé":""}</div></div></div>
    <h3>Achats</h3><div class="scroll" style="max-height:30vh;overflow-y:auto"><table><thead><tr><th>Date</th><th>Magasin</th><th>Événement</th><th class="r">Qté</th><th class="r">Prix TTC</th><th>Justificatif</th></tr></thead><tbody>${rs.slice().reverse().map(r=>`<tr><td class="num small">${fdate(r.date)}</td><td>${esc(r.fl)}</td><td class="small">${esc(r.ev||"")}</td><td class="r num">${qfmt(r.q)}</td><td class="r num">${r.pu?fm(r.pu):"·"}</td><td class="small">${docOf(r)}</td></tr>`).join("")||`<tr><td colspan="6" class="muted">Aucun achat enregistré.</td></tr>`}</tbody></table></div>
    ${mags.size?`<h3>Comparer les magasins</h3><div class="scroll"><table><thead><tr><th>Magasin</th><th class="r">Dernier prix</th><th class="r">Prix moyen</th><th class="r">Achats</th></tr></thead><tbody>${[...mags.values()].sort((p,q)=>p.last-q.last).map(x=>`<tr><td>${esc(x.l)}</td><td class="r num">${fm(x.last)}</td><td class="r num">${fm(x.sum/(x.q||1))}</td><td class="r num">${x.n}</td></tr>`).join("")}</tbody></table></div>`:""}
    <h3>Consommation par événement</h3><div class="scroll"><table><thead><tr><th>Événement</th><th class="r">Acheté</th><th class="r">Consommé</th><th class="r">Convives</th><th class="r">Par convive</th><th class="r">Coût</th><th class="r">Édition précédente</th></tr></thead><tbody>${cons.map(x=>{const p=prevOf(x.n);return `<tr><td>${esc(x.n)}</td><td class="r num">${x.ach?qfmt(x.ach):"·"}</td><td class="r num">${x.c?qfmt(x.c):"·"}${x.est?` <span class="pill neutral">estimé</span>`:""}</td><td class="r num">${x.cv||"·"}</td><td class="r num">${x.cv&&x.c?qfmt(Math.round(x.c/x.cv*100)/100):"·"}</td><td class="r num">${x.c&&pu?fm(x.c*pu):"·"}</td><td class="r num small">${p&&p.c?`${qfmt(p.c)} en ${esc(String(yearOf(p.n)||p.n))}`:"·"}</td></tr>`;}).join("")||`<tr><td colspan="7" class="muted">Pas encore utilisé à un événement.</td></tr>`}</tbody></table></div>`;
  if(!$("dlgAF").open)$("dlgAF").showModal();
}
document.addEventListener("click",e=>{const t=e.target.closest("[data-artfi]");if(t){e.preventDefault();openArtFiche(t.dataset.artfi);}});
$("dlgAF").addEventListener("click",e=>{if(e.target.closest("[data-arted],[data-artmv]"))$("dlgAF").close();});

// Résultat : marge globale de la buvette (les ventes par produit ne sont pas comptées)
function renderBuvMarge(e){
  const cv=e?convivesOf(e.name):0; if(cv&&$("evTiles"))$("evTiles").insertAdjacentHTML("beforeend",`<div class="tile"><h3>Par convive</h3><div class="v ${cls(e.res)}">${sg(e.res/cv)}</div><div class="s">résultat pour ${cv} convives</div></div>`);
  const el=$("evBuv"); if(!el)return;
  const rec=(e&&e.recCat["Buvette & caisse"])||0, dep=(e&&e.depCat["Boissons"])||0;
  el.hidden=!(rec>0||dep>0); if(el.hidden)return;
  const m=rec-dep;
  el.innerHTML=`<h2>Buvette : marge globale</h2><table><tbody>
    <tr><td>Recettes de la buvette</td><td class="r num">${fm(rec)}</td></tr>
    <tr><td>Boissons achetées pour l'événement</td><td class="r num">${fm(dep)}</td></tr>
    <tr class="total"><td>Marge</td><td class="r num ${cls(m)}">${sg(m)}${rec>0?` · ${pct(m/rec)}`:""}</td></tr></tbody></table>
    <p class="small muted" style="margin:0">Les ventes par produit ne sont pas comptées : la marge est calculée sur le total. Les boissons restées en réserve ne sont pas déduites.</p>`;
}

const APP_VERSION="19.8.1", APP_DATE="2026-12-02";
const CHANGELOG=[
  ["19.8.1","2026-12-02",["Comptes : bouton « Pas de justificatif » directement sur chaque dépense sans pièce jointe, sans ouvrir la fiche (noté dans le journal)."]],
  ["19.8","2026-12-02",["Dépense : nouvelle case « Pas de justificatif » ; la dépense ne compte plus dans « Sans justificatif » ni dans la liste de clôture.","Comptes : case « Vérifiée » directement dans la liste des opérations (cocher = vue sur le relevé bancaire, enregistré dans le journal)."]],
  ["19.7","2026-12-02",["Téléphone : « Comptes » revient dans la barre du bas ; Stock passe dans « Plus », qui est allégé (créations rares retirées, doublons supprimés, flèches).","Stock : liste compacte (article, quantité, état) ; toucher un article ouvre sa fiche, avec « Mouvement » et « Modifier ».","Événements : une ligne par événement (résultat et prévu), toute la ligne ouvre la fiche ; la fiche affiche Préparer · Clôturer · Résultat, sous-onglets sur une ligne.","Liste de clôture : bouton sous le texte.","Comptes : date non répétée, total du jour seulement s'il y a plusieurs opérations ; rapprochement : « Exporter les opérations du mois » (fichier limité au mois) au lieu de la sauvegarde complète.","Saisie : barre Annuler · + Autre · Enregistrer sur une ligne, Dupliquer et Supprimer à part ; seuls les événements en cours en raccourci.","Accueil : plus de rappel de budget ou de date pour les rubriques permanentes (fonctionnement…).","Pluriels accordés, boutons de 44 px minimum, bordures de champ plus visibles."]],
  ["19.6.2","2026-12-02",["Téléphone : dans toutes les fenêtres (saisie d'une opération, etc.), la barre Enregistrer / Annuler reste collée en bas de l'écran pendant le défilement ; la fenêtre ne dépasse plus la hauteur visible.","iPhone : le champ Date ne déborde plus à droite."]],
  ["19.6.1","2026-12-02",["Téléphone : la barre du bas ne se retrouve plus au milieu de l'écran après une saisie ou pendant le défilement (barre masquée pendant que le clavier est ouvert, page recalée à sa fermeture, barre opaque sans effet de flou, fond figé)."]],
  ["19.6","2026-12-01",["Refonte, étape 6 : écran « Achats et consommation » (Stock) calculé à partir des tickets et factures lus : dépenses par magasin, prix qui augmentent, magasin le moins cher par article, achats par convive d'une édition à l'autre.","Fiche article (clic sur un article) : stock et date de comptage, dernier prix, évolution sur un an, achats avec justificatif, comparaison des magasins, consommation par événement.","Résultat d'un événement : marge globale de la buvette (recettes de la buvette moins boissons achetées) ; l'analyse par produit et le mode soirée ne sont plus proposés."]],
  ["19.5","2026-12-01",["Refonte, étape 5 : Comptes simplifié en 3 vues, Toutes, Sans justificatif et À régler (avec leur nombre).","Bandeau mensuel « Rapprochement à faire » : télécharger la sauvegarde, la déposer à Claude avec le relevé PDF de la banque, puis « Marquer comme fait ».","Le pointage avec un relevé CSV passe dans « Plus » ; plus de sous-onglets sur Comptes."]],
  ["19.4","2026-12-01",["Refonte, étape 4 (fin) : le stock affiche « Compté le » pour chaque article ; après cette date, la quantité est calculée d'après les mouvements.","Inventaire partiel : seuls les articles comptés sont mis à jour, les autres gardent leur stock.","Comptage après un événement : la date du comptage est retenue pour chaque article compté ; la consommation est marquée « estimée » si le stock de départ n'avait jamais été compté.","Courses : calculées par défaut d'après les achats de la dernière édition, moins le stock connu (le calcul d'après le consommé reste au choix)."]],
  ["19.3.1","2026-12-01",["Photos : le document est d'abord joint et lu, puis Gemini lit les articles dans un second temps ; si Gemini ne répond pas, la saisie reste possible et un message clair remplace « Load failed »."]],
  ["19.3","2026-12-01",["Refonte, étape 4 : les photos de tickets et de factures sont lues par Gemini (gratuit) : fournisseur, date, total, paiement et chaque ligne d'article avec son code-barres.","Les PDF restent lus par le texte exact du document ; si les lignes ne collent pas au total, Gemini relit le document.","Contrôle affiché : la somme des lignes doit égaler le total du ticket.","Entrée en stock d'une facture : « Dépense déjà payée » proposé par défaut (paiement par virement)."]],
  ["19.2","2026-12-01",["Refonte, étape 3 : la fiche d'un événement se lit en 3 temps, Préparer, Clôturer et Résultat, chacun avec ses onglets ; elle s'ouvre sur le temps en cours.","Préparer : résumé du budget, des réservations, des courses par magasin et du fond de caisse.","Clôturer : liste de 4 étapes cochées automatiquement (recettes, justificatifs, comptage du stock, dépôt des espèces), avec un bouton pour chacune.","Accueil : l'événement à clôturer indique ce qu'il reste à faire ; le mode soirée n'est plus proposé."]],
  ["19.1","2026-12-01",["Refonte, étape 2 : un seul niveau d'accès. Toute personne acceptée a accès à tout ; seul l'administrateur accepte ou refuse les demandes et peut retirer un accès.","Réglages : « Accepter » en un clic ; bouton pour donner l'accès complet aux comptes qui avaient des droits limités."]],
  ["19.0","2026-12-01",["Refonte, étape 1 : menu à 5 entrées (Accueil, Événements, Comptes, Stock, Plus) ; bilans, encarts, documents, réglages et créations rares rangés dans « Plus ».","Un seul bouton « + Dépense, recette ou ticket » (et le bouton + sur téléphone).","Accueil : l'événement à clôturer ou le prochain événement en tête ; « À faire » limité aux 5 premiers points.","Raccourcis clavier retirés (Ctrl+Entrée pour enregistrer et Ctrl K pour rechercher restent).","L'application est découpée en trois fichiers : index.html, app.css et app.js."]],
  ["18.9","2026-12-01",["Stock : « Comptage après un événement ». On compte la réserve après l'événement ; l'écart avec le stock attendu est enregistré comme consommé à l'événement (sorties), sans avoir noté ce qui a été pris pendant l'événement."]],
  ["18.8","2026-12-01",["Lecture des tickets : un article n'est plus proposé sur la seule contenance (« Ricard 1 L » ne donne plus « Ketchup 1 kg ») ; litres et kilos ne sont plus confondus."]],
  ["18.7","2026-12-01",["Lecture des factures Super U (relevé compte client) : articles, quantités et prix TTC lus par colonnes, regroupés par code-barres ; les associations sont retenues par code-barres.","Packs (6 × 1,75 L, 20 × 25 cl) distingués des bouteilles à l'unité."]],
  ["18.6","2026-12-01",["Scan d'un ticket : nombre de lignes d'articles lues affiché, et lien « Copier le texte lu » directement sous le bouton de scan."]],
  ["18.5","2026-12-01",["Dépense déjà saisie : bouton « Scanner le ticket pour lire les articles » dans la fiche de l'opération (le montant, la date et l'intitulé déjà saisis ne sont pas modifiés)."]],
  ["18.4","2026-12-01",["Lecture des tickets : les mentions légales (capital, SAS, RCS…) et les montants supérieurs au total ne sont plus pris pour des articles.","Réception depuis un ticket : bouton « Copier le texte lu par le scan » pour vérifier ce que la reconnaissance a lu."]],
  ["18.3","2026-12-01",["Scan d'un ticket : les lignes d'articles sont lues et, à l'enregistrement de la dépense, proposées pour le stock (réception rattachée à la dépense, sans nouvelle dépense).","Chaque ligne du ticket est associée à un article du stock (à vérifier ou à ignorer) ; les associations choisies sont retenues pour les tickets suivants."]],
  ["18.2","2026-12-01",["Dépense déjà saisie : bouton « Entrer les articles en stock » dans la fiche de l'opération, qui reprend la liste de courses du fournisseur et rattache les articles à l'opération sans créer de nouvelle dépense.","Réception de stock : option « Déjà saisie dans le cahier » pour rattacher les articles à une dépense existante, avec contrôle du montant (le compte est bon / reste à détailler)."]],
  ["18.1","2026-12-01",["Pièces jointes : si le script Google du comité n'est pas encore à jour, l'envoi passe par le Drive comme avant au lieu d'échouer, avec un message clair."]],
  ["18.0","2026-11-30",["Dépenses « à régler » : une réception de stock crée par défaut une dépense à régler, qui n'entre ni dans les opérations, ni dans les soldes, ni dans les bilans tant qu'elle n'est pas payée.","Bloc « À régler » dans Opérations et dans la vue d'ensemble de l'événement : bouton « Payée » (date, compte, moyen de paiement, montant réel) et « C'est celle-ci » quand le paiement est déjà arrivé par l'import du relevé.","Réception de stock : choix « à régler », « déjà payée » ou « rien côté argent ».","Fiche opération : case « Pas encore payée » pour sortir une opération du cahier."]],
  ["17.2","2026-11-26",["Filtre « En stock » / « Épuisés » : onglet Articles du stock, tableau des articles en stock et choix d'un article dans la liste de courses (le tableau des articles en stock de la liste de courses n'affiche par défaut que les articles disponibles)."]],
  ["17.1","2026-11-26",["Liste de courses : ajouter un article du stock, retirer un article (rétablissable), remplacer un article par un autre du stock avec conversion de format (ex. canettes → packs de 24), pour un événement ou pour tous.","Liste de courses : tableau des articles en stock avec recherche, état, fournisseur et ajout direct à la liste."]],
  ["17.0","2026-11-26",["Liste de courses par fournisseur (onglet Courses de l'événement et du stock) : reprend la consommation de la dernière édition, d'une moyenne ou d'un autre événement, retire le stock actuel et regroupe les achats par fournisseur (Super U, ABD…) avec le coût estimé aux derniers prix payés.","Ajustement de la fréquentation en %, quantités modifiables, articles sous leur seuil ajoutés, copie, partage et impression par fournisseur.","« Enregistrer l'achat » ouvre la réception de stock préremplie pour ce fournisseur : la liste se met à jour après les courses.","Fiche article : fournisseur habituel et multiple d'achat (pack de 24, carton de 6…)."]],
  ["16.0","2026-11-24",["Scanner un ticket ou une facture (photo ou PDF) : montant, date, fournisseur, n° de facture, moyen de paiement et catégorie préremplis ; le document est joint à l'opération.","Les pièces jointes, logos et reçus fiscaux sont envoyés dans le Drive par le script du comité : plus besoin de se connecter à Google."]],
  ["15.0","2026-11-24",["Téléphone : toutes les fenêtres s'ouvrent depuis le bas et se ferment en glissant vers le bas ; boutons Enregistrer toujours visibles.","Listes de choix longues (événement, catégorie, article…) : panneau avec recherche.","Filtres repliés derrière un bouton « Filtres » ; cartes résumées (3 informations), détail au toucher.","Réglages en sections repliables.","Tirer vers le bas pour actualiser ; glisser depuis le bord gauche pour revenir ; « À faire » : glisser vers la gauche pour remettre à demain.","Mode soirée dans chaque événement : convives (HelloAsso + liste Excel) à cocher à l'arrivée, encaissement sur place, caisse, sorties de stock.","Thème clair ou sombre selon le réglage du téléphone, tant qu'aucun choix n'a été fait."]],
  ["14.5","2026-11-23",["Téléphone : le journal des connexions (Réglages) ne déborde plus sur les autres cadres."]],
  ["14.4","2026-11-23",["Liste Excel des réservations : reliée par son lien et toujours lue par le script Google du comité, sans jamais demander de connexion Google.","Réglages → HelloAsso → Tester vérifie aussi que le script sait lire les listes."]],
  ["14.3","2026-11-23",["Réservations : plus de message « fenêtre Google bloquée » ; un bouton « Relire le fichier » apparaît quand une autorisation Google est nécessaire.","Cartes sur téléphone : les intitulés (Adultes, Enfants…) restent affichés après une actualisation."]],
  ["14.2","2026-11-18",["Liste Excel : si le script Google n'est pas encore à jour, lecture par le Drive comme avant, sans message d'erreur."]],
  ["14.1","2026-11-18",["La liste Excel des réservations est lue par le script Google du comité : plus de fenêtre Google bloquée sur téléphone.","L'actualisation automatique ne demande plus de connexion Google."]],
  ["14.0","2026-11-18",["Version téléphone : en-tête compact avec recherche derrière une icône, onglets en pastilles sans défilement de côté.","Tableaux affichés en cartes sur téléphone (événements, budget, encarts, stock, bilans…).","Opérations groupées par jour ; glisser une ligne vers la droite pour la vérifier, vers la gauche pour la modifier.","Saisie en panneau bas d'écran : montant en grand, événements récents en un toucher.","Fiche d'un événement : rubriques en liste sur téléphone, actions dans le menu ⋯."]],
  ["13.3","2026-11-18",["Réservations : la dépense traiteur du budget peut être recalculée sur le nombre de repas (même prix adulte et enfant, ou deux prix)."]],
  ["13.2","2026-11-18",["Onglet Réservations dans la fiche d'un événement : repas adultes et enfants depuis HelloAsso (relié ou export) et depuis la liste Excel du Drive.","Mise à jour du budget avec les quantités réservées."]],
  ["13.1","2026-11-16",["Numéro de version affiché dans le menu et dans Réglages, avec l'historique des nouveautés.","Alerte quand une nouvelle version est en ligne, avec un bouton « Mettre à jour »."]],
  ["13","2026-11-16",["Administrateur, trésorier et membres du bureau avec droits en lecture ou écriture par domaine (comptes, stock, encarts, documents).","Mail à l'administrateur à chaque demande d'accès.","Journal des connexions et filtres dans l'historique des modifications."]],
  ["12d","2026-11-13",["Fiche annonceur complétée depuis l'annuaire officiel des entreprises (SIREN, forme, adresse)."]],
  ["12c","2026-11-13",["Sélecteur Google Drive avec « Mon Drive », choix du dossier par lien."]],
  ["12b","2026-11-13",["Reprise de l'arborescence Drive existante (années, événements, reçus, logos)."]],
  ["12","2026-11-13",["Documents et pièces jointes rangés dans Google Drive.","Reçus fiscaux CERFA générés, numérotés et envoyés par mail."]],
  ["11","2026-11-12",["Encarts : import des listes, une colonne par année, reconduction."]],
  ["10","2026-11-11",["Présentations plus lisibles, fond de caisse avant l'événement, budget sans le réalisé."]]
];
function verHtml(n){
  return CHANGELOG.slice(0,n||CHANGELOG.length).map(([v,d,it])=>`<div class="verb"><div class="row" style="gap:8px"><b>Version ${esc(v)}</b><span class="small muted">${fdate(d)}</span>${v===APP_VERSION?`<span class="pill good">installée</span>`:""}</div><ul>${it.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`).join("");
}
let NEWV=null;
async function checkVersion(manual){
  try{
    const t=await (await fetch("app.js?v="+Date.now(),{cache:"no-store"})).text();
    const v=(t.match(/const APP_VERSION="([^"]+)"/)||[])[1];
    NEWV=v&&v!==APP_VERSION?v:null;
    $("verBar").hidden=!NEWV; if(NEWV)$("verNew").textContent=NEWV;
    if($("verState"))$("verState").innerHTML=NEWV?`<span class="pill warn">version ${esc(NEWV)} disponible</span>`:`<span class="pill good">à jour</span>`;
    if(manual)flash(NEWV?`Version ${NEWV} disponible.`:"L'application est à jour.");
  }catch(e){if(manual)flash("Vérification impossible hors connexion.",true);}
}
async function updateApp(){
  try{const r=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();if(r)await r.update();}catch(e){}
  try{for(const k of await caches.keys())await caches.delete(k);}catch(e){}
  location.reload();
}
$("verSide").textContent="v"+APP_VERSION;
$("verSide").onclick=()=>{$("verList").innerHTML=verHtml();$("dlgVer").showModal();};
$("verGo").onclick=updateApp; $("verUpd").onclick=()=>NEWV?updateApp():checkVersion(true);
function renderVersion(){$("verNum").textContent=`${APP_VERSION} du ${fdate(APP_DATE)}`;$("verLast").innerHTML=verHtml(3);}
{const _r=renderReglages;renderReglages=function(){_r();renderVersion();};VIEWS.reglages=renderReglages;}
// nouveautés affichées une fois après une mise à jour
try{const seen=localStorage.getItem("cahier-version");if(seen&&seen!==APP_VERSION){setTimeout(()=>{$("verList").innerHTML=verHtml(CHANGELOG.findIndex(c=>c[0]===seen)>0?CHANGELOG.findIndex(c=>c[0]===seen):1);$("verHead").textContent=`Nouveautés de la version ${APP_VERSION}`;$("dlgVer").showModal();},1500);}localStorage.setItem("cahier-version",APP_VERSION);}catch(e){}
setTimeout(()=>checkVersion(false),4000);
setInterval(()=>{if(document.visibilityState==="visible")checkVersion(false);},30*60000);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")checkVersion(false);});

/* ================= v13.2 : réservations des repas (HelloAsso + liste Excel du Drive) ================= */
const RESA_SKIP=/annul|cancel|refund|rembours|abandon|contest|refus/i;
const tarifKind=t=>/enfant|kid|junior|-\s*1[0-2]\s*ans|moins de/i.test(t||"")?"en":/adulte|adult/i.test(t||"")?"ad":"";
const resaOf=n=>{const m=S.evenements.find(e=>eventKey(e.nom).parent===n);return (m&&m.resa)||{};};
const HA=()=>Object.assign({url:(S.publicCfg||{}).notifUrl||"",key:""},P().helloasso||{});
function resaTot(r){
  const z={ad:0,en:0}; for(const s of [r.ha,r.xl,r.adj])if(s){z.ad+=+s.ad||0;z.en+=+s.en||0;}
  return z;
}
// compte des billets à partir de lignes {tarif, statut, montant, nom}
function countTickets(rows){
  const out={ad:0,en:0,autres:{},montant:0,billets:0,commandes:new Set(),noms:new Set(),prix:{}}, grp=new Map();
  for(const r of rows){
    if(RESA_SKIP.test(r.statut||""))continue;
    const k=tarifKind(r.tarif);
    if(k){out[k]++;out.billets++;if(+r.montant>0)out.prix[k]=+r.montant;
      const gk=String(r.cmd||r.nom2||r.nom||Math.random()), g=grp.get(gk)||{id:String(r.cmd||gk).slice(0,40),n:String(r.nom2||r.nom||"").trim(),ad:0,en:0}; g[k]++; grp.set(gk,g);}
    else if(r.tarif)out.autres[r.tarif]=(out.autres[r.tarif]||0)+1;
    out.montant+=+r.montant||0; if(r.cmd)out.commandes.add(r.cmd);
    for(const n of [r.nom,r.nom2])if(n)out.noms.add(strip(n).trim());
  }
  return {ad:out.ad,en:out.en,autres:out.autres,montant:round2(out.montant),commandes:out.commandes.size,noms:[...out.noms].filter(Boolean).slice(0,400),prix:out.prix,part:[...grp.values()].slice(0,400)};
}
async function saveResa(name,patch,texte){
  const m=S.evenements.find(e=>eventKey(e.nom).parent===name), r=Object.assign({},(m&&m.resa)||{},patch);
  const op=m?{t:"update",col:"evenements",id:m.id,data:{resa:r}}:{t:"merge",col:"evenements",id:slug(name),data:{nom:name,resa:r}};
  return run(store.commit([op],{action:"Réservations",texte:`${name} : ${texte}`}),null);
}

/* ---------- HelloAsso, via le script Google du comité ---------- */
async function haCall(params){
  const c=HA(); if(!c.url||!c.key)throw new Error("HelloAsso n'est pas encore relié : Réglages → HelloAsso.");
  const r=await fetch(c.url+"?"+new URLSearchParams(Object.assign({key:c.key},params)),{redirect:"follow"});
  let j; try{j=await r.json();}catch(e){throw new Error("Réponse illisible du script : vérifiez qu'il est déployé en nouvelle version (guide, partie HelloAsso).");}
  if(j.error)throw new Error("HelloAsso : "+j.error);
  return j;
}
async function haSync(name,link){
  const l=link||resaOf(name).ha; if(!l||!l.slug)return;
  const j=await haCall({action:"items",type:l.type,slug:l.slug});
  const c=countTickets((j.items||[]).map(i=>({tarif:i.tarif,statut:i.etat,montant:i.montant,cmd:i.commande,nom:i.nom,nom2:i.payeur})));
  await saveResa(name,{ha:Object.assign({},l,{mode:"api",at:new Date().toISOString()},c)},`HelloAsso « ${l.titre||l.slug} » : ${c.ad} adulte(s), ${c.en} enfant(s)`);
  return c;
}
// export HelloAsso (fichier .xlsx ou .csv), utilisable sans relier l'API
function haFromExport(rows){
  let h=-1; for(let i=0;i<Math.min(rows.length,10);i++){if((rows[i]||[]).some(x=>/^tarif$/i.test(String(x||"").trim()))){h=i;break;}}
  if(h<0)return null;
  const H=rows[h].map(x=>strip(x)), col=re=>H.findIndex(x=>re.test(x));
  const cT=col(/^tarif$/), cM=col(/^montant tarif|^montant$/), cS=col(/statut/), cC=col(/reference commande|^commande/), cN=col(/^nom participant|^nom$/), cP=col(/^nom payeur/);
  return countTickets(rows.slice(h+1).filter(r=>r&&r[cT]).map(r=>({tarif:String(r[cT]),montant:parseNum(r[cM]),statut:cS>=0?String(r[cS]||""):"",cmd:cC>=0?r[cC]:null,nom:cN>=0?r[cN]:"",nom2:cP>=0?r[cP]:""})));
}

/* ---------- liste tenue à la main (Excel ou Google Sheets dans le Drive) ---------- */
function xlCount(rows){
  // en-tête : la première ligne qui contient « adulte » ou « enfant » (ou une colonne tarif / repas / formule)
  for(let i=0;i<Math.min(rows.length,15);i++){
    const H=(rows[i]||[]).map(x=>strip(x));
    const cA=H.findIndex(x=>/adulte/.test(x)), cE=H.findIndex(x=>/enfant/.test(x)), cT=H.findIndex(x=>/^(tarif|repas|formule|menu)/.test(x)), cN=H.findIndex(x=>/^nom/.test(x)), cQ=H.findIndex(x=>/^(nombre|nb|qte|quantite|personnes)/.test(x));
    const cS=H.findIndex(x=>/annul/.test(x)), cP=H.findIndex(x=>/^(paye|regle|paiement|reglement)/.test(x)), cF=H.findIndex(x=>/^prenom/.test(x));
    if(cA<0&&cE<0&&cT<0)continue;
    let ad=0,en=0,lignes=0; const noms=new Set(), ignor=[], part=[];
    for(const r of rows.slice(i+1)){
      if(!r||r.every(v=>v==null||String(v).trim()===""))continue;
      if(cN>=0&&/^total/i.test(String(r[cN]||"")))continue;
      if(cS>=0&&/^(x|oui|o|1|annul)/i.test(String(r[cS]||"").trim()))continue;
      let a=0,e=0;
      if(cA>=0||cE>=0){a=cA>=0?(parseNum(r[cA])||0):0;e=cE>=0?(parseNum(r[cE])||0):0;}
      else{const k=tarifKind(r[cT]);const q=cQ>=0?(parseNum(r[cQ])||1):1;if(k==="ad")a=q;else if(k==="en")e=q;else if(r[cT])ignor.push(String(r[cT]));}
      if(!a&&!e)continue;
      ad+=a;en+=e;lignes++; if(cN>=0&&r[cN])noms.add(strip(r[cN]).trim());
      const pv=cP>=0?String(r[cP]==null?"":r[cP]).trim():""; part.push({id:"l"+lignes,n:[cN>=0?r[cN]:"",cF>=0?r[cF]:""].filter(Boolean).join(" ").trim(),ad:a,en:e,p:cP<0?"":/^(oui|o|x|1|ok|paye|réglé|regle)/i.test(pv)?"payé":pv?"à payer ("+pv+")":"à payer"});
    }
    return {ad:round2(ad),en:round2(en),lignes,part:part.slice(0,400),noms:[...noms].slice(0,400),entete:i+1,colonnes:[cA>=0?rows[i][cA]:null,cE>=0?rows[i][cE]:null,cT>=0?rows[i][cT]:null].filter(Boolean).join(", "),ignores:[...new Set(ignor)].slice(0,8)};
  }
  return null;
}
async function xlRead(src,feuille,quiet){
  let buf;
  const hc=HA();
  if(hc.url&&hc.key){
    // lecture par le script Google du comité : aucune fenêtre de connexion, fonctionne sur tous les téléphones
    let j={}; try{j=await haCall({action:"fichier",id:src.id});}catch(e){if(/action inconnue/.test(e.message||""))throw new Error("le script Google n'est pas à jour : redéployez-le en « Nouvelle version » (guide, partie HelloAsso)");throw e;}
    if(!j.data)throw new Error("le script n'a pas renvoyé le fichier");
    if(j.data){const bin=atob(j.data), u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);buf=u.buffer;}
  }
  if(buf){}
  else if(quiet&&!(DRV.tok&&Date.now()<DRV.exp-60000))throw new Error("SKIP");
  else if(/google-apps\.spreadsheet/.test(src.m||""))buf=await (await gfetch(GD+"/"+src.id+"/export?mimeType="+encodeURIComponent("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))).arrayBuffer();
  else buf=await driveDownload(src.id);
  const wb=XLSX.read(buf,{type:"array",raw:true});
  const want=feuille&&wb.SheetNames.includes(feuille)?feuille:null;
  return {wb,sheets:wb.SheetNames,feuille:want};
}
function pickSheet(wb,name,given){
  if(given&&wb.SheetNames.includes(given))return given;
  const k=strip(famOf(name)), y=String(yearOf(name)||"");
  return wb.SheetNames.find(s=>strip(s).includes(k)&&(!y||s.includes(y)))||wb.SheetNames.find(s=>strip(s).includes(k)||k.includes(strip(s)))||wb.SheetNames[0];
}
async function xlSync(name,src,quiet){
  src=src||resaOf(name).xl; if(!src||!src.id)return;
  const {wb}=await xlRead(src,null,quiet), sh=pickSheet(wb,name,src.feuille);
  const c=xlCount(XLSX.utils.sheet_to_json(wb.Sheets[sh],{header:1,raw:true,defval:null}));
  if(!c)throw new Error(`Feuille « ${sh} » : aucune colonne « Adultes », « Enfants » ou « Tarif / Repas » trouvée.`);
  await saveResa(name,{xl:Object.assign({id:src.id,n:src.n,u:src.u,m:src.m,feuille:sh,feuilles:wb.SheetNames,at:new Date().toISOString()},c)},`liste « ${src.n} » (${sh}) : ${c.ad} adulte(s), ${c.en} enfant(s)`);
  return c;
}

/* ---------- onglet Réservations de la fiche ---------- */
let RESA_BUSY=false, XL_AUTH=false;
async function resaRefresh(name,quiet){
  if(RESA_BUSY)return; RESA_BUSY=true; const r=resaOf(name), errs=[];
  try{
    if(r.ha&&r.ha.mode==="api"){try{await haSync(name);}catch(e){errs.push(e.message||String(e));}}
    if(r.xl&&r.xl.id){try{await xlSync(name,null,quiet);XL_AUTH=false;}catch(e){
      if(e.message==="SKIP"||/fenêtre|bloqué/.test(e.message||""))XL_AUTH=true;
      else if(!(quiet&&/Google Drive n'est pas/.test(e.message||"")))errs.push("Liste Excel : "+(e.message||e));}}
  }finally{RESA_BUSY=false;}
  if(errs.length)flash(errs.join(" · "),true); else if(!quiet)flash(XL_AUTH?"HelloAsso à jour. Liste Excel : touchez « Relire le fichier ».":"Réservations à jour.");
  if(FICHE===name)renderResa(name);
}
function renderResa(name){
  const r=resaOf(name), t=resaTot(r), w=canWrite(), ha=r.ha, xl=r.xl, adj=r.adj||{};
  const L=pvLines(name), lAd=L.find(l=>l.sens==="rec"&&tarifKind(l.libelle)==="ad"), lEn=L.find(l=>l.sens==="rec"&&tarifKind(l.libelle)==="en");
  const ago=d=>{if(!d)return "";const x=new Date(d);return isNaN(x)?d:x.toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}).replace(" "," à ");};
  const dup=ha&&xl&&ha.noms&&xl.noms?xl.noms.filter(n=>n&&ha.noms.some(h=>h&&(h===n||h.split(" ")[0]===n.split(" ")[0]&&n.split(" ")[0].length>3))):[];
  const tl=(h,v,sub)=>`<div class="tile"><h3>${h}</h3><div class="v">${v}</div>${sub?`<div class="s">${sub}</div>`:""}</div>`;
  $("rsTiles").innerHTML=tl("Repas adultes",qfmt(t.ad),lAd?"au budget : "+qfmt(+lAd.qte||0):"pas de ligne au budget")+tl("Repas enfants",qfmt(t.en),lEn?"au budget : "+qfmt(+lEn.qte||0):"pas de ligne au budget")+tl("Total des repas",qfmt(t.ad+t.en),ha&&ha.montant?fm(ha.montant)+" payés sur HelloAsso":"");
  const row=(lbl,s,extra,act)=>`<tr><td><b>${lbl}</b>${extra?`<div class="small muted">${extra}</div>`:""}</td><td class="r num">${s?qfmt(+s.ad||0):"·"}</td><td class="r num">${s?qfmt(+s.en||0):"·"}</td><td class="small">${act||""}</td></tr>`;
  $("rsTable").innerHTML=`<thead><tr><th>Source</th><th class="r">Adultes</th><th class="r">Enfants</th><th></th></tr></thead><tbody>
    ${row("HelloAsso",ha,ha?`${esc(ha.titre||ha.fichier||"")} · ${ha.commandes||0} commande(s)${ha.mode==="api"?" · mis à jour le "+ago(ha.at):" · export du "+ago(ha.at)}${ha.autres&&Object.keys(ha.autres).length?`<br>Autres tarifs non comptés : ${esc(Object.entries(ha.autres).map(([k,v])=>`${k} (${v})`).join(", "))}`:""}`:"Pas encore relié.",w?`<button type="button" class="mini" id="rsHaLink">${ha?"Changer":"Relier un formulaire"}</button><button type="button" class="mini" id="rsHaFile">Importer un export</button>${ha?`<button type="button" class="mini" data-rsx="ha">Retirer</button>`:""}`:"")}
    ${row("Liste Excel du Drive",xl,xl?`<a href="${esc(xl.u||"#")}" target="_blank" rel="noopener">${esc(xl.n||"")}</a> · feuille ${xl.feuilles&&xl.feuilles.length>1&&w?`<select id="rsSheet" aria-label="Feuille">${xl.feuilles.map(f=>`<option ${f===xl.feuille?"selected":""}>${esc(f)}</option>`).join("")}</select>`:esc(xl.feuille||"")} · ${xl.lignes||0} ligne(s) · colonnes ${esc(xl.colonnes||"")} · lu le ${ago(xl.at)}`:"Pas encore reliée.",w?`${xl&&XL_AUTH?`<button type="button" class="mini primary" id="rsXlAuth">Relire le fichier (autoriser Google)</button>`:""}<button type="button" class="mini" id="rsXlLink">${xl?"Changer":"Choisir le fichier"}</button>${xl?`<button type="button" class="mini" data-rsx="xl">Retirer</button>`:""}`:"")}
    <tr><td><b>Ajustement</b><div class="small muted">invités, réservations sur place, corrections${adj.note?" · "+esc(adj.note):""}</div></td><td class="r">${w?`<input type="text" inputmode="numeric" id="rsAdjA" value="${adj.ad||""}" placeholder="0" style="width:64px;text-align:right" aria-label="Ajustement adultes">`:qfmt(+adj.ad||0)}</td><td class="r">${w?`<input type="text" inputmode="numeric" id="rsAdjE" value="${adj.en||""}" placeholder="0" style="width:64px;text-align:right" aria-label="Ajustement enfants">`:qfmt(+adj.en||0)}</td><td>${w?`<input type="text" id="rsAdjN" value="${esc(adj.note||"")}" placeholder="motif" style="width:140px" aria-label="Motif"><button type="button" class="mini" id="rsAdjS">OK</button>`:""}</td></tr>
  </tbody><tfoot><tr><th>Total</th><th class="r num">${qfmt(t.ad)}</th><th class="r num">${qfmt(t.en)}</th><th></th></tr></tfoot>`;
  $("rsDup").hidden=!dup.length;
  $("rsDup").innerHTML=dup.length?`Noms présents dans HelloAsso et dans la liste Excel, à vérifier (comptés deux fois ?) : <b>${esc(dup.join(", "))}</b>. Corrigez si besoin avec l'ajustement.`:"";
  $("rsBud").hidden=!w||!(ha||xl||adj.ad||adj.en);
  renderTraiteur(name);
  $("rsSync").hidden=!(ha&&ha.mode==="api"||xl);
}
function resaBudgetPlan(name){
  const r=resaOf(name), t=resaTot(r), L=pvLines(name).map(l=>Object.assign({},l)), ch=[];
  const prix={ad:(r.ha&&r.ha.prix&&r.ha.prix.ad)||null,en:(r.ha&&r.ha.prix&&r.ha.prix.en)||null};
  for(const k of ["ad","en"]){
    const q=t[k]; let l=L.find(x=>x.sens==="rec"&&tarifKind(x.libelle)===k);
    if(!l){if(!q)continue;const pu=prix[k];l={id:"l"+k+Date.now().toString(36),sens:"rec",poste:"Réservations (repas, emplacements)",libelle:k==="ad"?"Repas adulte":"Repas enfant",qte:null,pu:pu||null,montant:0,statut:"prevu",echeance:"",note:""};L.push(l);ch.push({l,avant:null});}
    else ch.push({l,avant:{qte:l.qte,montant:l.montant}});
    l.qte=q; if(!(+l.pu>0)&&prix[k])l.pu=prix[k]; if(+l.pu>0)l.montant=round2(q*(+l.pu)); l.note=`Réservations au ${fdate(today())}`;
  }
  return {L,ch};
}
function wireResa(){
  const name=FICHE;
  document.addEventListener("click",async e=>{
    const t=e.target.closest("#rsHaLink,#rsHaFile,#rsXlLink,#rsXlAuth,#rsAdjS,[data-rsx],#rsBud,#rsSync"); if(!t||!FICHE)return;
    const n=FICHE;
    try{
      if(t.id==="rsSync"){const r=resaOf(n);if(r.xl&&r.xl.id&&(!(HA().url&&HA().key)||XL_AUTH))driveWarm();return resaRefresh(n);}
      if(t.id==="rsHaFile")return $("rsFile").click();
      if(t.id==="rsXlAuth"){await driveToken();const c=await xlSync(n);XL_AUTH=false;flash(`Liste relue : ${c.ad} adulte(s), ${c.en} enfant(s).`);return renderResa(n);}
      if(t.id==="rsHaLink"){
        flash("Lecture des formulaires HelloAsso…");
        const j=await haCall({action:"forms"}), fs=(j.forms||[]).sort((a,b)=>String(b.debut||"").localeCompare(String(a.debut||"")));
        if(!fs.length)return flash("Aucun formulaire trouvé sur HelloAsso.",true);
        const k=strip(famOf(n)), y=String(yearOf(n)||"");
        const guess=fs.find(f=>strip(f.titre).split(/[^a-z0-9]+/).some(w=>w.length>4&&k.includes(w))&&(!y||String(f.debut||"").startsWith(y)))||fs[0];
        $("hfList").innerHTML=fs.map(f=>`<label class="drow"><input type="radio" name="hf" value="${esc(f.type+"|"+f.slug)}" ${f===guess?"checked":""}><span><b>${esc(f.titre)}</b> <span class="small muted">${esc(f.typeLbl||f.type)}${f.debut?" · "+fdate(String(f.debut).slice(0,10)):""}${f.etat?" · "+esc(f.etat):""}</span></span></label>`).join("");
        $("hfFor").textContent=n; $("dlgHF").showModal(); return;
      }
      if(t.id==="rsXlLink"&&HA().url&&HA().key){$("xlUrl").value="";$("xlErr").hidden=true;$("xlFor").textContent=n;$("dlgXL").showModal();return;}
      if(t.id==="rsXlLink"){
        const l=await drivePick({multi:false,mime:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.google-apps.spreadsheet,text/csv",title:"Choisir la liste des réservations"});
        if(!l.length)return; flash("Lecture de la liste…");
        const c=await xlSync(n,Object.assign(l[0],{u:l[0].u||`https://drive.google.com/file/d/${l[0].id}/view`}));
        flash(`Liste lue : ${c.ad} adulte(s), ${c.en} enfant(s).`); return renderResa(n);
      }
      if(t.id==="rsAdjS"){await saveResa(n,{adj:{ad:parseNum($("rsAdjA").value)||0,en:parseNum($("rsAdjE").value)||0,note:$("rsAdjN").value.trim()}},`ajustement ${parseNum($("rsAdjA").value)||0} adulte(s), ${parseNum($("rsAdjE").value)||0} enfant(s)`);return renderResa(n);}
      if(t.dataset.rsx){if(!await ask(t.dataset.rsx==="ha"?"Retirer HelloAsso de cet événement ?":"Retirer la liste Excel de cet événement ? Le fichier reste dans le Drive.","Retirer"))return;const r=Object.assign({},resaOf(n));delete r[t.dataset.rsx];const m=S.evenements.find(x=>eventKey(x.nom).parent===n);if(m)await run(store.commit([{t:"update",col:"evenements",id:m.id,data:{resa:r}}],{action:"Réservations",texte:`${n} : source retirée`}),"Retiré.");return renderResa(n);}
      if(t.id==="rsBud"){
        const {L,ch,tr}=resaBudgetPlan(n);
        if(!ch.length)return flash("Aucune réservation à reporter.",true);
        const txt=ch.map(({l,avant,dep})=>`${dep?"Dépense":"Recette"} · ${l.libelle} : ${avant&&+avant.qte?qfmt(+avant.qte)+" → ":""}${qfmt(l.qte)}${+l.pu>0?` × ${fm(+l.pu)} = ${fm(l.montant)}`:dep?` repas = ${fm(l.montant)}`:" (prix unitaire à saisir dans le budget)"}${dep&&avant?` (avant ${fm(+avant.montant||0)})`:""}`).join("\n");
        if(!await ask(`Mettre à jour le budget de ${n} ?\n\n${txt}`,"Mettre à jour"))return;
        if(tr&&tr.line)await saveResa(n,{traiteur:Object.assign({},tr,{line:(ch.find(c=>c.dep)||{l:{}}).l.id||tr.line})},`traiteur ${tr.pa?fm(tr.pa)+" par repas":""}`);
        const keep=pvEv; pvEv=n; await savePv(L,`quantités reprises des réservations (${ch.map(c=>c.l.libelle+" "+qfmt(c.l.qte)+(c.dep?" = "+fm(c.l.montant):"")).join(", ")})`,"Budget mis à jour."); pvEv=keep; return renderResa(n);
      }
    }catch(err){flash(err.message||String(err),true);}
  });
  document.addEventListener("change",async e=>{
    if(e.target.id==="rsSheet"&&FICHE){const n=FICHE,src=Object.assign({},resaOf(n).xl,{feuille:e.target.value});try{await xlSync(n,src);renderResa(n);}catch(err){flash(err.message||String(err),true);}}
  });
  $("rsFile").addEventListener("change",async e=>{
    const f=e.target.files[0]; e.target.value=""; if(!f||!FICHE)return; const n=FICHE;
    try{const c=haFromExport(await readTable(f)); if(!c)throw new Error("Ce fichier n'est pas un export HelloAsso (colonne « Tarif » introuvable).");
      const old=resaOf(n).ha||{};
      await saveResa(n,{ha:Object.assign(old.mode==="api"?{}:old,{mode:"fichier",fichier:f.name,titre:old.titre||"",at:new Date().toISOString()},c)},`export HelloAsso « ${f.name} » : ${c.ad} adulte(s), ${c.en} enfant(s)`);
      flash(`Export lu : ${c.ad} adulte(s), ${c.en} enfant(s), ${fm(c.montant)}.`); renderResa(n);}
    catch(err){flash(err.message||String(err),true);}
  });
  $("fHF").addEventListener("submit",async ev=>{
    ev.preventDefault(); const v=(document.querySelector('[name="hf"]:checked')||{}).value; if(!v)return;
    const [type,slug]=v.split("|"), lbl=document.querySelector('[name="hf"]:checked').closest("label").querySelector("b").textContent, n=$("hfFor").textContent;
    $("dlgHF").close(); flash("Lecture des réservations HelloAsso…");
    try{const c=await haSync(n,{type,slug,titre:lbl});flash(`HelloAsso : ${c.ad} adulte(s), ${c.en} enfant(s).`);renderResa(n);}catch(err){flash(err.message||String(err),true);}
  });
}
wireResa();
// réglages HelloAsso
function renderHaSettings(){const c=HA();$("haUrl").value=c.url||"";$("haKey").value=c.key||"";}
$("haSave").onclick=()=>run(store.commit([{t:"merge",col:"parametres",id:"general",data:{helloasso:{url:$("haUrl").value.trim(),key:$("haKey").value.trim()}}}],{action:"Réglages",texte:"Liaison HelloAsso enregistrée"}),"Liaison HelloAsso enregistrée.");
$("haTest").onclick=async()=>{try{await run(store.commit([{t:"merge",col:"parametres",id:"general",data:{helloasso:{url:$("haUrl").value.trim(),key:$("haKey").value.trim()}}}],[]),null);const j=await haCall({action:"forms"});flash(`HelloAsso relié : ${(j.forms||[]).length} formulaire(s) trouvé(s).`);}catch(e){flash(e.message||String(e),true);}};
{const _r=renderReglages;renderReglages=function(){_r();if(canWrite())renderHaSettings();};VIEWS.reglages=renderReglages;}


/* ---------- dépense traiteur, calculée sur le nombre de repas ---------- */
function trConf(name){
  const r=resaOf(name), c=Object.assign({line:"",pa:null,pe:null,same:true},r.traiteur||{}), L=pvLines(name).filter(l=>l.sens==="dep");
  if(!r.traiteur){const g=L.find(l=>/traiteur|cassoulet|repas|menu|plat/i.test(`${l.libelle} ${l.poste}`));c.line=g?g.id:"__new";if(g&&+g.pu>0)c.pa=+g.pu;}
  return c;
}
function renderTraiteur(name){
  if(!$("rsTr"))return;
  const c=trConf(name), L=pvLines(name).filter(l=>l.sens==="dep"), t=resaTot(resaOf(name));
  $("rsTrLine").innerHTML=`<option value="">· ne pas mettre à jour</option><option value="__new" ${c.line==="__new"?"selected":""}>Créer une ligne « Traiteur »</option>`+L.map(l=>`<option value="${esc(l.id)}" ${l.id===c.line?"selected":""}>${esc(l.libelle||l.poste)} · ${fm(+l.montant||0)}</option>`).join("");
  if(document.activeElement!==$("rsTrPa"))$("rsTrPa").value=c.pa!=null?dec(c.pa):"";
  if(document.activeElement!==$("rsTrPe"))$("rsTrPe").value=c.pe!=null?dec(c.pe):"";
  $("rsTrSame").checked=c.same!==false; $("rsTrPeF").hidden=$("rsTrSame").checked;
  trInfo(name,t);
}
function trRead(){
  const same=$("rsTrSame").checked, pa=parseNum($("rsTrPa").value);
  return {line:$("rsTrLine").value,pa:pa>0?pa:null,pe:same?null:(parseNum($("rsTrPe").value)>0?parseNum($("rsTrPe").value):null),same};
}
function trCost(c,t){if(!(c.pa>0))return null;return round2(t.ad*c.pa+t.en*(c.same?c.pa:(c.pe>0?c.pe:c.pa)));}
function trInfo(name,t){const c=trRead(), v=trCost(c,t||resaTot(resaOf(name)));$("rsTrInfo").textContent=c.line&&v!=null?`soit ${fm(v)} pour ${qfmt((t||resaTot(resaOf(name))).ad+(t||resaTot(resaOf(name))).en)} repas`:"";}
["rsTrLine","rsTrPa","rsTrPe","rsTrSame"].forEach(id=>$(id).addEventListener(id==="rsTrLine"||id==="rsTrSame"?"change":"input",()=>{if(!FICHE)return;$("rsTrPeF").hidden=$("rsTrSame").checked;
  if(id==="rsTrLine"){const l=pvLines(FICHE).find(x=>x.id===$("rsTrLine").value);if(l&&+l.pu>0&&!parseNum($("rsTrPa").value))$("rsTrPa").value=dec(+l.pu);}
  trInfo(FICHE);}));
// ajout au plan de mise à jour du budget
const _plan=resaBudgetPlan;
resaBudgetPlan=function(name){
  const p=_plan(name), c=trRead(), t=resaTot(resaOf(name)), v=trCost(c,t);
  p.tr=c;
  if(c.line&&v!=null&&t.ad+t.en>0){
    let l=c.line==="__new"?null:p.L.find(x=>x.id===c.line), avant=null;
    if(!l){l={id:"ltr"+Date.now().toString(36),sens:"dep",poste:"Traiteur & repas",libelle:"Traiteur",qte:null,pu:null,montant:0,statut:"prevu",echeance:"",note:""};p.L.push(l);}
    else avant={qte:l.qte,montant:l.montant};
    const pe=c.same?c.pa:(c.pe||c.pa);
    l.qte=t.ad+t.en; l.pu=c.same||pe===c.pa?c.pa:null; l.montant=v;
    l.note=c.same||pe===c.pa?`${qfmt(t.ad+t.en)} repas au ${fdate(today())}`:`${qfmt(t.ad)} adultes × ${fm(c.pa)} + ${qfmt(t.en)} enfants × ${fm(pe)}, au ${fdate(today())}`;
    p.ch.push({l,avant,dep:true});
  }
  return p;
};
/* ================= v14 : version téléphone ================= */
// recherche : icône sur téléphone
$("gqBtn").onclick=()=>{document.body.classList.toggle("srch");if(document.body.classList.contains("srch"))setTimeout(()=>$("gq").focus(),30);};
$("gq").addEventListener("blur",()=>{if(!$("gq").value)setTimeout(()=>document.body.classList.remove("srch"),200);});

// tableaux en cartes : chaque cellule reçoit le titre de sa colonne
const CARDS_SKIP="#lnTable,#rTable,#evLines,#gqRes table";
function cardify(root){
  (root||document).querySelectorAll("table").forEach(t=>{
    if(t.matches(CARDS_SKIP)||t.querySelector("tr.lr")||t.closest(".nocards")){if(t.dataset.cards)delete t.dataset.cards;return;}
    const hr=t.tHead&&t.tHead.rows.length?t.tHead.rows[t.tHead.rows.length-1]:null;
    if(!hr){delete t.dataset.cards;return;}
    const H=[];[...hr.cells].forEach(c=>{const n=+c.colSpan||1;for(let i=0;i<n;i++)H.push((c.textContent||"").trim());});
    if(H.length<4){delete t.dataset.cards;return;}
    const sig=H.join("|");
    if(t.dataset.cards===sig&&!t.querySelector("tbody tr:not([data-cl]),tfoot tr:not([data-cl])"))return;
    t.dataset.cards=sig;
    const ct=t.dataset.ct!=null?+t.dataset.ct:H.findIndex(h=>h);
    t.querySelectorAll("tbody tr,tfoot tr").forEach(tr=>{
      tr.dataset.cl="1";
      const cells=[...tr.cells];
      if(cells.length===1||cells.length<=2&&cells.some(c=>c.colSpan>2)){tr.classList.add("full");return;}
      let col=0;
      cells.forEach(c=>{const n=+c.colSpan||1;c.dataset.l=H[col]||"";c.classList.toggle("ct",col===Math.max(0,ct));c.classList.toggle("wide",n>1);col+=n;});
    });
  });
}
let CFY=0;
new MutationObserver(()=>{if(CFY)return;CFY=requestAnimationFrame(()=>{CFY=0;cardify();});}).observe(document.body,{childList:true,subtree:true});

// opérations : glisser vers la droite = vérifiée, vers la gauche = modifier
(function(){
  let tr=null,x0=0,y0=0,dx=0,lock=0;
  document.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="touch"||!matchMedia("(max-width:700px)").matches)return;
    const r=e.target.closest("tr.lr"); if(!r||e.target.closest("input,a,button,label"))return;
    tr=r;x0=e.clientX;y0=e.clientY;dx=0;lock=0;
  },{passive:true});
  document.addEventListener("pointermove",e=>{
    if(!tr)return; const mx=e.clientX-x0,my=e.clientY-y0;
    if(!lock){if(Math.abs(my)>10){tr=null;return;}if(Math.abs(mx)>12)lock=1;else return;}
    dx=Math.max(-120,Math.min(120,mx)); tr.classList.add("swiping"); tr.style.transform=`translateX(${dx}px)`;
    tr.classList.toggle("sw-ok",dx>70); tr.classList.toggle("sw-ed",dx<-70);
  },{passive:true});
  const end=async()=>{
    if(!tr)return; const r=tr,d=dx; tr=null;
    r.classList.remove("swiping","sw-ok","sw-ed"); r.style.transform="";
    if(!lock)return;
    const id=r.dataset.row, e=S.ecr.find(x=>x.id===id); if(!e)return;
    if(d<=-70){openEcriture(id);return;}
    if(d>=70&&canWrite()){
      const v=!e.pointe;
      await run(store.commit([{t:"update",col:"ecritures",id,data:{pointe:v}}],{action:"Pointage",texte:`${e.designation} : ${v?"vérifiée":"à vérifier"}`}),v?"Opération vérifiée.":"Opération remise à vérifier.");
    }
  };
  document.addEventListener("pointerup",end); document.addEventListener("pointercancel",()=>{if(tr){tr.style.transform="";tr.classList.remove("swiping","sw-ok","sw-ed");tr=null;}});
})();

// saisie : événements récents en un toucher
function renderEvChips(){
  const box=$("eEvChips"); if(!box)return;
  const sel=$("eEvt"), opts=[...sel.options].map(o=>o.value).filter(v=>v&&v!=="__new");
  const open=evList().filter(x=>isOpen(x)).map(x=>x.name).filter(n=>opts.includes(n));
  // 19.7 : seuls les événements en cours (les clos ne sont plus proposés en raccourci)
  const recent=[]; for(const l of M.lines.slice().reverse()){const p=l.kind==="event"?l.parent:null;if(p&&open.includes(p)&&!recent.includes(p))recent.push(p);if(recent.length>=3)break;}
  const list=[...new Set([...open.slice(0,3),...recent])].slice(0,4);
  const hors=opts.find(v=>/^hors/i.test(v)||/AUTRE/.test(v));
  if(hors&&!list.includes(hors))list.push(hors);
  box.innerHTML=list.map(n=>`<button type="button" class="${sel.value===n?"on":""}" data-evchip="${esc(n)}">${esc(n)}</button>`).join("");
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-evchip]");if(!b)return;const s=$("eEvt");s.value=b.dataset.evchip;s.dispatchEvent(new Event("change",{bubbles:true}));renderEvChips();});
$("eEvt").addEventListener("change",renderEvChips);
{const _o=openEcriture;openEcriture=function(id,preset){_o(id,preset);renderEvChips();};}

// opérations : affichage par tranches
var LN_LIM=150;
document.addEventListener("click",e=>{if(e.target.id==="lnMore"){LN_LIM+=200;renderLines();}});

function rubHtml(name,tab,e){
  const chev=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>`;
  if(tab!=="apercu"){const l=(FICHE_TABS.find(x=>x[0]===tab)||[,""])[1];return `<div class="fh-rub rubback"><a href="${ficheHash(name,"apercu")}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"></path></svg>Vue d'ensemble</a><b>${esc(l)}</b></div>`;}
  const L=pvLines(name), prev=L.length?sumOf(L,l=>(l.sens==="rec"?1:-1)*(+l.montant||0)):null, t=resaTot(resaOf(name));
  let nd=0; try{nd=allDocs().filter(d=>d.evenement&&eventKey(d.evenement).parent===name).length;}catch(err){}
  const info={soiree:["convives, caisse, sorties de stock",t.ad+t.en?qfmt(t.ad+t.en)+" repas":""],budget:[L.length?`${L.length} ligne(s)`:"à préparer",prev!=null?"prévu "+sg(prev):""],resa:[t.ad+t.en?"HelloAsso et liste du Drive":"aucune source reliée",t.ad+t.en?qfmt(t.ad+t.en)+" repas":""],caisse:["fond de caisse et comptages",""],buvette:["ventes, prix, marge",""],stock:["sorties et retours",""],comparer:["avec les éditions précédentes",""],docs:["factures, devis, contrats",nd?String(nd):""],ops:[e?`${e.lines.length} opération(s)`:"aucune opération",e?sg(e.res):""]};
  return `<nav class="fh-rub rub" aria-label="Rubriques de l'événement">${FICHE_TABS.filter(([k])=>k!=="apercu").map(([k,l])=>`<a href="${ficheHash(name,k)}"><span>${esc(l)}<small>${esc((info[k]||[""])[0])}</small></span><b>${esc((info[k]||["",""])[1]||"")}</b>${chev}</a>`).join("")}</nav>`;
}


/* liste Excel : reliée par son lien et lue par le script, sans connexion Google */
$("fXL").addEventListener("submit",async ev=>{
  ev.preventDefault(); const n=$("xlFor").textContent, u=$("xlUrl").value.trim();
  const id=(u.match(/\/d\/([\w-]{20,})/)||u.match(/[?&]id=([\w-]{20,})/)||u.match(/^([\w-]{25,})$/)||[])[1];
  if(!id){$("xlErr").textContent="Lien non reconnu : copiez le lien du fichier depuis Google Drive.";$("xlErr").hidden=false;return;}
  $("xlErr").hidden=true; flash("Lecture de la liste…");
  try{const j=await haCall({action:"fichier",id});
    const c=await xlSync(n,{id,n:j.nom||"Liste des réservations",u:/^https?:/.test(u)?u:`https://drive.google.com/file/d/${id}/view`,m:j.mime||""});
    $("dlgXL").close(); XL_AUTH=false; flash(`Liste lue : ${c.ad} adulte(s), ${c.en} enfant(s).`); renderResa(n);}
  catch(e){$("xlErr").textContent=/action inconnue/.test(e.message||"")?"Le script Google n'est pas à jour : redéployez-le en « Nouvelle version » (guide, partie HelloAsso).":(e.message||String(e));$("xlErr").hidden=false;}
});
$("xlPick").onclick=async()=>{
  try{const l=await drivePick({multi:false,mime:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.google-apps.spreadsheet,text/csv",title:"Choisir la liste des réservations"});
    if(l.length){$("xlUrl").value=l[0].u||`https://drive.google.com/file/d/${l[0].id}/view`;$("fXL").requestSubmit();}}
  catch(e){$("xlErr").textContent=e.message||String(e);$("xlErr").hidden=false;}
};
// test des réglages : vérifie aussi que le script sait lire les fichiers
$("haTest").onclick=async()=>{
  try{await run(store.commit([{t:"merge",col:"parametres",id:"general",data:{helloasso:{url:$("haUrl").value.trim(),key:$("haKey").value.trim()}}}],[]),null);
    const j=await haCall({action:"forms"}); let f="";
    try{await haCall({action:"fichier",id:"test"});}catch(e){f=/action inconnue/.test(e.message||"")?" Attention : le script n'est pas à jour, il ne sait pas lire les listes Excel (redéployez-le en « Nouvelle version »).":"";}
    flash(`HelloAsso relié : ${(j.forms||[]).length} formulaire(s) trouvé(s).${f||" Lecture des listes Excel : prête."}`,!!f);}
  catch(e){flash(e.message||String(e),true);}
};
/* ================= v15 : ergonomie téléphone ================= */
const MOB=()=>matchMedia("(max-width:700px)").matches;
const buzz=()=>{try{navigator.vibrate&&navigator.vibrate(12);}catch(e){}};

/* --- thème : suit le téléphone tant qu'aucun choix n'a été fait --- */
try{matchMedia("(prefers-color-scheme: light)").addEventListener("change",ev=>{if(!localStorage.getItem("cahier-theme"))setTheme(ev.matches?"jour":"nuit",true);});}catch(e){}

/* --- panneaux du bas : glisser vers le bas pour fermer --- */
(function(){
  let d=null,y0=0,dy=0,ok=false;
  document.addEventListener("touchstart",e=>{
    if(!MOB())return; const dl=e.target.closest("dialog[open]"); if(!dl)return;
    const r=dl.getBoundingClientRect(), y=e.touches[0].clientY;
    if(dl.scrollTop>0&&y-r.top>60)return;
    if(e.target.closest("input,textarea,select,button,a,.pkw,#pkList"))return;
    d=dl;y0=y;dy=0;ok=dl.scrollTop<=0;
  },{passive:true});
  document.addEventListener("touchmove",e=>{
    if(!d||!ok)return; dy=e.touches[0].clientY-y0;
    if(dy>0){d.classList.add("dragging");d.style.transform=`translateY(${dy}px)`;}
  },{passive:true});
  document.addEventListener("touchend",()=>{
    if(!d)return; const dl=d; d=null; dl.classList.remove("dragging"); dl.style.transform="";
    if(dy>110){dl.close();buzz();}
  });
})();

/* --- listes de choix longues : panneau avec recherche --- */
let PK=null;
function pkOpen(sel){
  PK=sel;
  const lab=(sel.id&&document.querySelector(`label[for="${sel.id}"]`))||sel.closest(".field")&&sel.closest(".field").querySelector("label");
  $("pkTitle").textContent=(lab&&lab.textContent.trim())||sel.getAttribute("aria-label")||"Choisir";
  $("pkQ").value=""; pkRender(); $("dlgPick").showModal();
  if(sel.options.length>12)setTimeout(()=>$("pkQ").focus(),250);
}
function pkRender(){
  const sel=PK, q=strip($("pkQ").value); let h="", grp=null;
  for(const o of sel.options){
    if(o.disabled&&!o.value)continue;
    const g=o.parentElement.tagName==="OPTGROUP"?o.parentElement.label:null;
    if(q&&!strip(o.textContent).includes(q))continue;
    if(g!==grp){grp=g;if(g)h+=`<div class="pkg">${esc(g)}</div>`;}
    h+=`<button type="button" data-pk="${o.index}" class="${o.index===sel.selectedIndex?"on":""}">${esc(o.textContent)}</button>`;
  }
  $("pkList").innerHTML=h||`<p class="muted small" style="padding:12px">Aucun résultat.</p>`;
}
$("pkQ").addEventListener("input",pkRender);
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-pk]"); if(b&&PK){PK.selectedIndex=+b.dataset.pk;PK.dispatchEvent(new Event("input",{bubbles:true}));PK.dispatchEvent(new Event("change",{bubbles:true}));$("dlgPick").close();buzz();return;}
  const w=e.target.closest(".pkw"); if(w&&MOB()){const s=w.querySelector("select");if(s&&!s.disabled){e.preventDefault();pkOpen(s);}}
});
function pkWrap(root){
  (root||document).querySelectorAll("select").forEach(s=>{
    if(s.closest(".pkw")||s.id==="pkQ"||s.multiple)return;
    if(s.options.length<8&&!s.classList.contains("evsel"))return;
    const w=document.createElement("span"); w.className="pkw"; s.parentNode.insertBefore(w,s); w.appendChild(s);
  });
}

/* --- filtres repliés : un bouton « Filtres » et le filtre actif --- */
function chipFold(){
  document.querySelectorAll(".chips").forEach(c=>{
    const items=[...c.children].filter(x=>!x.classList.contains("cft"));
    if(items.length<5){c.classList.remove("cfold");return;}
    c.classList.add("cfold");
    let t=c.querySelector(":scope>.cft");
    if(!t){t=document.createElement("button");t.type="button";t.className="chip cft";c.prepend(t);}
    const n=items.length, txt=c.classList.contains("open")?"Fermer ▴":`Filtres (${n}) ▾`;
    if(t.textContent!==txt)t.textContent=txt;
    const ex=c.classList.contains("open")?"true":"false"; if(t.getAttribute("aria-expanded")!==ex)t.setAttribute("aria-expanded",ex);
  });
}
document.addEventListener("click",e=>{
  const t=e.target.closest(".cft"); if(t){const c=t.parentElement;c.classList.toggle("open");chipFold();return;}
  const ch=e.target.closest(".chips.cfold.open>*:not(.cft)"); if(ch&&MOB())setTimeout(()=>{const c=ch.closest(".chips")||document.querySelector(".chips.cfold.open");document.querySelectorAll(".chips.cfold.open").forEach(x=>x.classList.remove("open"));chipFold();},0);
});

/* --- cartes résumées : 3 informations clés, le reste au toucher --- */
function cardSummary(){
  document.querySelectorAll("table[data-cards]").forEach(t=>{
    const hr=t.tHead&&t.tHead.rows[t.tHead.rows.length-1]; if(!hr)return;
    const H=[]; [...hr.cells].forEach(c=>{for(let i=0;i<(+c.colSpan||1);i++)H.push((c.textContent||"").trim());});
    const years=H.map(h=>+((h.match(/\b(20\d\d)\b/)||[])[1]||0)), ymax=Math.max(0,...years);
    const score=i=>{const h=strip(H[i]||"");let s=0;if(ymax&&years[i]===ymax)s+=50;if(/statut|etat/.test(h))s+=40;if(/resultat|montant|total|solde|prix|stock|recette|depense|quantite|qte/.test(h))s+=30;if(/date|le$/.test(h))s+=10;return s-i*.1;};
    t.querySelectorAll("tbody tr[data-cl]:not(.full)").forEach(tr=>{
      if(tr.dataset.sm)return; tr.dataset.sm="1";
      const cells=[...tr.cells].filter(c=>!c.classList.contains("ct")&&c.dataset.l!==""&&!c.classList.contains("wide"));
      if(cells.length<=4)return;
      let col=0; const idx=new Map(); [...tr.cells].forEach(c=>{idx.set(c,col);col+=(+c.colSpan||1);});
      const keep=new Set(cells.filter(c=>(c.textContent||"").trim()&&(c.textContent||"").trim()!=="·").sort((a,b)=>score(idx.get(b))-score(idx.get(a))).slice(0,3));
      cells.forEach(c=>c.classList.toggle("mo",!keep.has(c)));
      tr.classList.add("cmp");
    });
  });
}
document.addEventListener("click",e=>{
  if(!MOB())return; const tr=e.target.closest("tr.cmp"); if(!tr||e.target.closest("a,button,input,select,label,textarea"))return;
  tr.classList.toggle("open");
});

/* --- réglages : sections repliables --- */
function reglAcc(){
  let open={}; try{open=JSON.parse(sessionStorage.getItem("cahier-regl")||"{}");}catch(e){}
  document.querySelectorAll("#v-reglages>.card, #v-reglages .card").forEach((c,i)=>{
    if(c.classList.contains("acc"))return; const h=c.querySelector("h2"); if(!h)return;
    c.classList.add("acc"); c.dataset.acc=h.textContent.trim(); if(open[c.dataset.acc])c.classList.add("open");
  });
}
document.addEventListener("click",e=>{
  if(!MOB())return; const f=e.target.closest("#v-reglages .card.acc>:first-child"); if(!f||e.target.closest("button,a,input,select,label"))return;
  const c=f.parentElement; c.classList.toggle("open");
  try{const o=JSON.parse(sessionStorage.getItem("cahier-regl")||"{}");o[c.dataset.acc]=c.classList.contains("open");sessionStorage.setItem("cahier-regl",JSON.stringify(o));}catch(err){}
});

/* --- « À faire » : glisser vers la gauche = plus tard (24 h) --- */
const laterGet=()=>{try{const m=JSON.parse(localStorage.getItem("cahier-plustard")||"{}"),n=Date.now();for(const k in m)if(m[k]<n)delete m[k];return m;}catch(e){return {};}};
function todoLater(){
  const ul=$("hTodo"); if(!ul)return; const m=laterGet(); let hid=0;
  ul.querySelectorAll("li").forEach(li=>{const k=strip((li.querySelector(".tx")||li).textContent).replace(/\d+/g,"#").slice(0,80);li.dataset.k=k;const h=!!m[k];li.hidden=h;if(h)hid++;});
  let p=$("hLater"); if(hid&&!p){p=document.createElement("button");p.type="button";p.id="hLater";p.className="link small";ul.after(p);}
  if(p){p.hidden=!hid;const tx=`${hid} tâche(s) remise(s) à plus tard · tout afficher`;if(p.textContent!==tx)p.textContent=tx;}
}
document.addEventListener("click",e=>{if(e.target.id==="hLater"){localStorage.removeItem("cahier-plustard");todoLater();}});
(function(){
  let li=null,x0=0,y0=0,dx=0,lock=0;
  document.addEventListener("touchstart",e=>{if(!MOB())return;const l=e.target.closest("ul.todo li");if(!l||e.target.closest("a,button"))return;li=l;x0=e.touches[0].clientX;y0=e.touches[0].clientY;dx=0;lock=0;},{passive:true});
  document.addEventListener("touchmove",e=>{if(!li)return;const mx=e.touches[0].clientX-x0,my=e.touches[0].clientY-y0;if(!lock){if(Math.abs(my)>10){li=null;return;}if(Math.abs(mx)>12)lock=1;else return;}dx=Math.min(0,mx);li.classList.add("swiping");li.style.transform=`translateX(${dx}px)`;},{passive:true});
  document.addEventListener("touchend",()=>{if(!li)return;const l=li;li=null;l.classList.remove("swiping");l.style.transform="";if(dx<-90){const m=laterGet();m[l.dataset.k]=Date.now()+864e5;localStorage.setItem("cahier-plustard",JSON.stringify(m));buzz();todoLater();flash("Remis à demain.");}});
})();

/* --- pluriels (19.7) : « 3 article(s) » devient « 3 articles », « 1 article(s) » devient « 1 article ».
   Le nombre est cherché avant le mot dans le même texte, sinon dans l'élément précédent (ex. <b>3</b> article(s)). --- */
(function(){
  const numIn=t=>{const m=String(t||"").match(/(\d[\d\s  ]*(?:,\d+)?)(?!.*\d)/s);return m?parseFloat(m[1].replace(/[\s  ]/g,"").replace(",",".")):null;};
  const prevText=n=>{let p=n.previousSibling;while(p&&!(p.textContent||"").trim())p=p.previousSibling;if(!p&&n.parentNode&&n.parentNode!==document.body){p=n.parentNode.previousSibling;while(p&&!(p.textContent||"").trim())p=p.previousSibling;}return p?p.textContent:"";};
  const fix=node=>{
    const t=node.nodeValue; if(!t||t.indexOf("(s)")<0)return;
    let last=null;
    const out=t.replace(/(\d[\d\s  ]*(?:,\d+)?)|\(s\)/g,(m,num)=>{
      if(num){last=parseFloat(num.replace(/[\s  ]/g,"").replace(",","."));return m;}
      if(last==null)last=numIn(prevText(node));
      if(last==null)return m;
      return Math.abs(last)>=2?"s":"";
    });
    if(out!==t)node.nodeValue=out;
  };
  const walk=root=>{
    if(root.nodeType===3){fix(root);return;}
    if(root.nodeType!==1||/^(SCRIPT|STYLE|TEXTAREA|INPUT)$/.test(root.tagName))return;
    const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT); let n; const ns=[];
    while((n=w.nextNode()))if(n.nodeValue.indexOf("(s)")>=0)ns.push(n);
    ns.forEach(fix);
  };
  let q=new Set(), sch=false;
  const flush=()=>{sch=false;const a=[...q];q.clear();a.forEach(walk);};
  new MutationObserver(ms=>{for(const m of ms){if(m.type==="characterData")q.add(m.target);else m.addedNodes.forEach(x=>q.add(x));}if(!sch){sch=true;requestAnimationFrame(flush);}})
    .observe(document.body,{childList:true,subtree:true,characterData:true});
  walk(document.body);
})();

/* --- clavier du téléphone (19.6.1) : barre du bas masquée pendant la saisie, page recalée à la fermeture ---
   Sur iPhone, après la fermeture du clavier, la zone d'affichage reste décalée et la barre fixée en bas
   se retrouve au milieu de l'écran jusqu'au prochain défilement. */
(function(){
  const typing=el=>!!el&&(el.tagName==="TEXTAREA"||el.tagName==="SELECT"||(el.tagName==="INPUT"&&!/^(checkbox|radio|button|submit|reset|file|range|color)$/i.test(el.type))||el.isContentEditable);
  let t=null;
  const relayout=()=>{
    document.body.classList.remove("kb");
    // force le navigateur à recalculer la position des éléments fixes
    requestAnimationFrame(()=>{window.scrollTo(window.scrollX,window.scrollY);});
  };
  document.addEventListener("focusin",e=>{if(typing(e.target)){clearTimeout(t);document.body.classList.add("kb");}});
  document.addEventListener("focusout",()=>{clearTimeout(t);t=setTimeout(()=>{if(!typing(document.activeElement))relayout();},120);});
  const vv=window.visualViewport;
  if(vv){
    let open=false;
    vv.addEventListener("resize",()=>{
      const nowOpen=vv.height<window.innerHeight*0.78;
      if(open&&!nowOpen)relayout();
      open=nowOpen;
    });
  }
})();

/* --- tirer vers le bas pour actualiser, glisser depuis le bord gauche pour revenir --- */
(function(){
  let y0=0,x0=0,pull=0,edge=false,act=false;
  const ptr=$("ptr");
  document.addEventListener("touchstart",e=>{
    act=false; if(!MOB()||document.querySelector("dialog[open]"))return;
    const t=e.touches[0]; x0=t.clientX; y0=t.clientY; pull=0;
    edge=x0<22; act=edge||(window.scrollY<=0&&!e.target.closest("tr.lr,ul.todo li,input,textarea,select"));
  },{passive:true});
  document.addEventListener("touchmove",e=>{
    if(!act)return; const t=e.touches[0], dx=t.clientX-x0, dy=t.clientY-y0;
    if(edge)return;
    if(dy>0&&window.scrollY<=0&&Math.abs(dx)<40){pull=Math.min(140,dy);ptr.style.transform=`translate(-50%,${Math.min(70,pull*.6)-60}px) rotate(${pull*2}deg)`;}
  },{passive:true});
  document.addEventListener("touchend",e=>{
    if(!act)return; act=false; const t=e.changedTouches[0], dx=t.clientX-x0, dy=t.clientY-y0;
    if(edge){if(dx>90&&Math.abs(dy)<60&&location.hash&&location.hash!=="#accueil"){buzz();history.back();}return;}
    ptr.style.transform="";
    if(pull>90){ptr.classList.add("spin");ptr.style.transform="translate(-50%,10px)";buzz();doRefresh().finally(()=>{ptr.classList.remove("spin");ptr.style.transform="";});}
  });
})();
async function doRefresh(){
  try{
    if(FICHE&&/#fiche\/resa\//.test(location.hash))await resaRefresh(FICHE);
    else{render();flash("À jour.");}
    checkVersion(false);
  }catch(e){flash(e.message||String(e),true);}
}

/* --- application après chaque affichage --- */
let V15=0;
new MutationObserver(()=>{if(V15)return;V15=requestAnimationFrame(()=>{V15=0;if(MOB()){pkWrap();chipFold();cardSummary();reglAcc();todoLater();}});}).observe(document.body,{childList:true,subtree:true});

/* ================= mode soirée ================= */
function partOf(name){
  const r=resaOf(name), out=[];
  for(const [src,s] of [["ha",r.ha],["xl",r.xl]])if(s&&s.part)s.part.forEach((p,i)=>out.push(Object.assign({k:src+":"+(p.id||i),src},p)));
  return out.sort((a,b)=>String(a.n).localeCompare(String(b.n),"fr"));
}
let SOIR_F="tous";
function renderSoiree(name){
  const r=resaOf(name), t=resaTot(r), P=partOf(name), arr=r.arr||{}, w=canWrite(), q=strip($("svQ").value);
  const nArr=P.filter(p=>arr[p.k]).reduce((s,p)=>s+(+p.ad||0)+(+p.en||0),0);
  $("svHead").innerHTML=`<div class="tile"><h3>Repas réservés</h3><div class="v">${qfmt(t.ad+t.en)}</div><div class="s">${qfmt(t.ad)} adultes · ${qfmt(t.en)} enfants</div></div><div class="tile"><h3>Déjà arrivés</h3><div class="v">${qfmt(nArr)}</div><div class="s">${P.length?`sur ${qfmt(P.reduce((s,p)=>s+(+p.ad||0)+(+p.en||0),0))} dans la liste`:"liste à actualiser"}</div></div>`;
  $("svBig").innerHTML=`${w?`<button type="button" class="prim" data-sv="encaisser">Encaisser sur place<small>repas, entrée, buvette (espèces)</small></button>`:""}<a href="${ficheHash(name,"caisse")}">Caisse<small>fond, comptage du soir</small></a>${canStock()?`<button type="button" data-sv="sortie">Sortie de stock<small>boissons, consommables</small></button>`:""}<a href="${ficheHash(name,"buvette")}">Buvette<small>prix, ventes</small></a>`;
  $("svFilt").innerHTML=[["tous","Tous"],["att","Pas encore arrivés"],["ok","Arrivés"]].map(([k,l])=>`<button type="button" class="chip ${SOIR_F===k?"on":""}" data-svf="${k}">${l}</button>`).join("");
  const L=P.filter(p=>(SOIR_F==="tous"||(SOIR_F==="ok")===!!arr[p.k])&&(!q||strip(p.n).includes(q)));
  $("svList").innerHTML=P.length?(L.map(p=>`<div class="cv ${arr[p.k]?"ok":""}"><span class="nm"><b>${esc(p.n||"Sans nom")}</b><small>${[p.ad?p.ad+" adulte(s)":"",p.en?p.en+" enfant(s)":""].filter(Boolean).join(" · ")} · ${p.src==="ha"?"HelloAsso (payé)":esc(p.p||"liste Excel")}</small></span>${w?`<button type="button" class="arr" data-arr="${esc(p.k)}">${arr[p.k]?"Arrivé ✓":"Arrivé"}</button>`:arr[p.k]?`<span class="pill good">arrivé</span>`:""}</div>`).join("")||`<p class="muted">Personne pour ce filtre.</p>`):`<p class="muted">La liste des convives se remplit à la prochaine actualisation des réservations (onglet Réservations → Actualiser).</p>`;
}
document.addEventListener("click",async e=>{
  let t;
  if((t=e.target.closest("[data-svf]"))){SOIR_F=t.dataset.svf;renderSoiree(FICHE);return;}
  if((t=e.target.closest("[data-arr]"))&&FICHE){
    const n=FICHE, r=resaOf(n), arr=Object.assign({},r.arr||{}), k=t.dataset.arr; if(arr[k])delete arr[k]; else arr[k]=new Date().toISOString().slice(11,16);
    const m=S.evenements.find(x=>eventKey(x.nom).parent===n); if(!m)return; buzz();
    await store.commit([{t:"update",col:"evenements",id:m.id,data:{resa:Object.assign({},r,{arr})}}],[]); renderSoiree(n); return;
  }
  if((t=e.target.closest("[data-sv]"))&&FICHE){
    if(t.dataset.sv==="sortie")return quick("sortie");
    openEcriture(null,{evenement:FICHE,date:today(),compte:"CC",type:"Espece",poste:""});
    $("eRec").checked=true; $("eRec").dispatchEvent(new Event("change",{bubbles:true}));
    const ty=[...$("eType").options].find(o=>/esp/i.test(o.value));if(ty)$("eType").value=ty.value;
  }
});
$("svQ").addEventListener("input",()=>FICHE&&renderSoiree(FICHE));

/* ================= v16 : lecture des tickets et factures ================= */
async function haPost(body){
  const c=HA(); if(!c.url||!c.key)throw new Error("Le script Google du comité n'est pas relié : Réglages → HelloAsso.");
  let r; try{r=await fetch(c.url,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(Object.assign({key:c.key},body)),redirect:"follow"});}catch(e){throw new Error("Pas de réponse du script Google (réseau coupé ou délai dépassé). Réessayez dans un moment.");}
  let j; try{j=await r.json();}catch(e){throw new Error("Le script Google du comité n'est pas à jour : il ne sait pas encore recevoir les pièces ni lire les tickets. Ajoutez-lui le complément « Pièces » puis redéployez-le en « Nouvelle version ».");}
  if(j.error)throw new Error(/action inconnue|requête illisible/.test(j.error)?"Le script Google n'est pas à jour : redéployez-le en « Nouvelle version » (guide, partie HelloAsso).":j.error);
  return j;
}
const b64=buf=>{const u=new Uint8Array(buf);let s="";for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s);};
// dossier déjà relié (arborescence reprise) : son identifiant, sinon le chemin par noms
function knownFolder(path){
  const c=dcfg(), root=c.rootId, F=Object.assign({},c.folders||{},DRV.folders);
  if(!root)return null;
  return F[[root,...path].join("/")]||(path.length>1&&F[[root,"*",...path.slice(1)].join("/")])||null;
}
function folderReq(path){
  const c=dcfg(), id=knownFolder(path);
  return id?{dossier:id}:{racine:c.rootId||"",chemin:c.rootId?path:["Comité des fêtes – Documents",...path]};
}
// envoi d'un fichier par le script : aucune connexion Google pour le membre
async function scriptUpload(file,path,name){
  const j=await haPost(Object.assign({action:"upload",nom:name||file.name,mime:file.type||"application/octet-stream",data:b64(await file.arrayBuffer())},folderReq(path)));
  return {id:j.id,name:j.nom,mimeType:j.mime,webViewLink:j.url};
}
{const _du=driveUpload;driveUpload=async function(file,path,name){const c=HA();if(c.url&&c.key){try{return await scriptUpload(file,path,name);}catch(e){if(!/pas à jour/.test(e.message||""))throw e;}}return _du(file,path,name);};}

/* --- analyse du texte lu --- */
function parseTicket(txt){
  const T=String(txt||"").replace(/\r/g,""), L=T.split("\n").map(l=>l.trim()).filter(Boolean);
  const AMT=/(\d{1,3}(?:[  .]\d{3})+|\d+)[,.](\d{2})(?!\d)/g;
  const num=s=>parseFloat(s.replace(/[  .](?=\d{3}(?:\D|$))/g,"").replace(",","."));
  const out={};
  // montant : la ligne « total à payer » la plus explicite
  const KW=[[/net\s*[aà]\s*payer|montant\s*[aà]\s*payer|total\s*[aà]\s*payer|reste\s*[aà]\s*payer|montant\s*d[uû]|pour\s*la\s*somme\s*de/i,4],[/total\s*t\.?t\.?c|montant\s*t\.?t\.?c|total\s*facture/i,3],[/\btotal\b/i,2],[/\b(cb|carte|esp[eè]ces|montant|[aà]\s*payer|r[eé]gl[eé])\b/i,1]];
  let best=null;
  L.forEach((l,i)=>{
    let w=0; for(const [re,s] of KW)if(re.test(l)){w=s;break;}
    if(!w||/sous.?total|\btva\b|\bh\.?t\.?\b|hors\s*taxe|remise|rendu|[eé]conomi|fid[eé]lit|avoir|cagnotte|limite|solde|plafond|capital|cr[eé]dit/i.test(l))return;
    let m=[...l.matchAll(AMT)]; if(!m.length&&L[i+1])m=[...L[i+1].matchAll(AMT)];
    for(const x of m){const v=num(x[0]);if(v>0&&v<100000&&(!best||w>best.w||(w===best.w&&v>best.v)))best={v,w};}
  });
  if(!best){const all=L.filter(l=>!/limite|solde|plafond|capital|cr[eé]dit|\/kg|\/l\b|tva|\bht\b/i.test(l)).flatMap(l=>[...l.matchAll(AMT)].map(x=>num(x[0]))).filter(v=>v>0&&v<20000);if(all.length)best={v:Math.max(...all),w:0};}
  if(best)out.montant=round2(best.v), out.sur=best.w>=2;
  // date : la première date plausible (au plus 2 ans en arrière)
  const MO={janv:1,jan:1,fevr:2,fev:2,mars:3,avr:4,mai:5,juin:6,juil:7,aout:8,sept:9,sep:9,oct:10,nov:11,dec:12};
  const now=Date.now(), ok=(y,m,d)=>{if(y<100)y+=2000;const t=Date.UTC(y,m-1,d);return m>=1&&m<=12&&d>=1&&d<=31&&t<=now+2*864e5&&t>=now-730*864e5?`${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`:null;};
  const DRE=/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})\b/g, d1=l=>{for(const x of l.matchAll(DRE)){const d=ok(+x[3],+x[2],+x[1]);if(d)return d;}return null;};
  L.forEach((l,i)=>{if(out.date||!/\bdate\b|facture\s+du|\ble\s+\d/i.test(l)||/livraison|[eé]ch[eé]ance|naissance/i.test(l))return;out.date=d1(l.replace(/.*?\bdate\b/i,""))||(L[i+1]&&!/livraison|[eé]ch[eé]ance/i.test(L[i+1])?d1(L[i+1]):null);});
  if(!out.date)for(const l of L){if(/livraison|[eé]ch[eé]ance/i.test(l))continue;const d=d1(l);if(d){out.date=d;break;}}
  if(!out.date)out.date=d1(T)||undefined;
  if(!out.date)for(const x of strip(L.filter(l=>!/offert|jusqu|\bau\b|valable|promo/i.test(l)).join("\n")).matchAll(/\b(\d{1,2})\s+(janv|jan|fevr|fev|mars|avr|mai|juin|juil|aout|sept|sep|oct|nov|dec)[a-z]*\.?\s+(\d{4})/g)){const d=ok(+x[3],MO[x[2]],+x[1]);if(d){out.date=d;break;}}
  // numéro de facture
  const f=T.match(/(?:facture|fact\.?|invoice)\s*(?:n[°oº]\.?|num[ée]ro)?\s*[:#]?\s*([A-Z0-9][A-Z0-9\-\/]{3,})/i); if(f&&/\d{3}/.test(f[1]))out.facture=f[1];
  if(!out.facture)L.forEach((l,i)=>{if(out.facture||!/n[°oº]\s*(de\s*)?facture|facture\s*n[°oº]/i.test(l))return;const m=(l.replace(/.*facture\s*n[°oº]?|.*n[°oº]\s*(de\s*)?facture/i,"")+" "+(L[i+1]||"")).match(/\b([A-Z]{0,3}\d{4,}[A-Z0-9\-\/]*)\b/);if(m)out.facture=m[1];});
  // moyen de paiement
  const fac=/facture/i.test(T);
  if(/\bCB\b|carte\s*bancaire|sans\s*contact|\bvisa\b|mastercard|paiement\s*carte/i.test(T)&&!fac)out.type="CB";
  else if(/esp[eè]ces/i.test(T)&&!fac)out.type="Espece";
  else if(/mode\s*de\s*r[eè]glement[\s\S]{0,600}?ch[eè]que/i.test(T))out.type="Cheques";
  else if(fac&&/virement|iban|\brib\b|pr[eé]l[eè]vement/i.test(T))out.type=/pr[eé]l[eè]vement/i.test(T)?"Prélevement":"Virement";
  else if(/\bCB\b|carte\s*bancaire/i.test(T))out.type="CB";
  // fournisseur : un nom déjà connu du cahier, sinon la première ligne qui ressemble à un nom
  const ST=strip(T), seen=new Map();
  const GEN=/^(paiement|paiemt|prlv|prelevement|prélèvement|vir|virement|sepa|cb|carte|achat|facture|fact|remise|retrait|cheque|chèque|frais|cotisation|commission|avoir|ticket|du|de|le|la|x+\d*|\d[\d\/.:]*)$/i;
  for(const e of S.ecr.slice(-800)){if(!(+e.depense>0))continue;let w=String(e.designation||"").split(/\s[-–:·]\s/)[0].trim().split(/\s+/);while(w.length&&GEN.test(w[0]))w.shift();const base=w.join(" ").split(/\s\d/)[0].trim().split(/\s+/).filter(Boolean);if(!base.length||GEN.test(base[0]))continue;
    for(let k=Math.min(3,base.length);k>=1;k--){const n=base.slice(0,k).join(" ");if(n.length>=3&&!seen.has(strip(n)))seen.set(strip(n),{n,e});}}
  // sigles : « ARIEGE BOISSONS DISTRIBUTION » = ABD
  const acr=new Set(); L.slice(0,12).forEach(l=>{const w=l.split(/\s{2,}/)[0].split(/\s+/).filter(x=>/^[A-ZÀ-Ü][A-Za-zÀ-ü'-]{2,}$/.test(x)&&!/^(SAS|SARL|EURL|SA|ET|DE|DU|DES)$/i.test(x));if(w.length>=2&&w.length<=4)acr.add(strip(w.map(x=>x[0]).join("")));});
  // le fournisseur figure en tête du document (ou en bas d'un ticket) : on ne cherche que là
  const HEAD=strip([...L.slice(0,12),...L.slice(-4)].join("\n"));
  let hit=null; for(const [k,v] of seen){const re=new RegExp("(^|[^a-z0-9])"+k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"([^a-z0-9]|$)");if((re.test(HEAD)||acr.has(k))&&(!hit||k.length>strip(hit.n).length))hit=v;}
  if(!hit){const SL=L.map(l=>strip(l));for(const [k,v] of seen){if(k.length>=5&&SL.some(l=>l.startsWith(k+" ")||l===k)&&(!hit||k.length>strip(hit.n).length))hit=v;}}
  if(hit){out.fournisseur=hit.n;out.modele=hit.e;}
  else{const l=L.find(x=>/[a-zA-Z]{3}/.test(x)&&!/^page\s*\d|^france$|ticket|bienvenue|merci|caisse|t[eé]l|siret|siren|facture|date|www|http|@|tva|client|rue|avenue|route|\bzc\b|\bza\b|\bzi\b|\d{5}/i.test(x));if(l)out.fournisseur=l.replace(/\s{2,}/g," ").slice(0,40).replace(/\b([A-ZÀ-Ü])([A-ZÀ-Ü]+)\b/g,(m,a,b)=>a+b.toLowerCase());}
  return out;
}

/* --- dans la fenêtre d'opération --- */
function scanMark(id){const el=$(id);if(el){el.classList.add("ocrf");el.addEventListener("input",()=>el.classList.remove("ocrf"),{once:true});}}
// réponse de Gemini (script Google, action « ia ») → en-tête + lignes au format du cahier
const IA_PAY={CB:"CB",Especes:"Espece",Cheque:"Cheques",Virement:"Virement",Prelevement:"Prélevement"};
function iaNorm(o){
  if(!o||typeof o!=="object")return null;
  const n=v=>{const x=typeof v==="number"?v:parseFloat(String(v==null?"":v).replace(/\s/g,"").replace(",","."));return isFinite(x)?x:0;};
  const lignes=(Array.isArray(o.lignes)?o.lignes:[]).map(l=>{const q=n(l.quantite)||1,t=n(l.total_ttc),pu=t?round2(t/q):round2(n(l.prix_unitaire_ttc));const ean=String(l.ean||"").replace(/\D/g,"");
    return Object.assign({label:String(l.libelle||"").replace(/\s+/g," ").trim().slice(0,80),q:Math.round(q*1000)/1000,pu},/^\d{8,14}$/.test(ean)?{ean}:{});}).filter(l=>l.label&&l.pu>0).slice(0,120);
  const head={}, tot=n(o.total_ttc);
  if(tot>0&&tot<100000){head.montant=round2(tot);head.sur=true;}
  const d=String(o.date||""), t=Date.parse(d);
  if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&t<=Date.now()+2*864e5&&t>=Date.now()-730*864e5)head.date=d;
  if(o.fournisseur&&String(o.fournisseur).trim())head.fournisseur=String(o.fournisseur).replace(/\s+/g," ").trim().slice(0,40);
  if(o.numero&&/\d{3}/.test(o.numero))head.facture=String(o.numero).trim().slice(0,30);
  if(IA_PAY[o.paiement])head.type=IA_PAY[o.paiement];
  return {head,lignes,modele:o.modele||""};
}
// contrôle : somme des lignes = total du document (à 1 % près, remises globales mises à part)
function tkCheck(lignes,tot){
  if(!lignes||!lignes.length||!(tot>0))return null;
  const s=round2(sumOf(lignes,l=>l.q*l.pu)); return {s,tot,ok:Math.abs(s-tot)<=Math.max(0.05,tot*0.01)};
}
async function scanTicket(file){
  const st=$("eScanS"); st.hidden=false; st.className="msg"; st.textContent="Lecture du document…";
  try{
    const f=/^image\//.test(file.type)?await shrinkImage(file):file, img=/^image\//.test(f.type), mime=f.type||"image/jpeg", data=b64(await f.arrayBuffer());
    const evt=$("eEvt").value&&$("eEvt").value!=="__new"?$("eEvt").value:"", dt=$("eDate").value||today();
    const path=evt?[String(yearOf(evt)||dt.slice(0,4)),eventKey(evt).parent]:[dt.slice(0,4),"À classer"];
        const j=await haPost(Object.assign({action:"ocr",garder:true,nom:`${dt} ${f.name}`.replace(/[\\/:*?"<>|]+/g," "),mime,data},folderReq(path)));
    let r=parseTicket(j.texte), ia=iaNorm(j.ia), iaErr=j.iaErreur||"";
    eTicketTxt=String(j.texte||"").slice(0,8000);
    eTicket=ia&&ia.lignes.length?ia.lignes:(parseFactureColonnes(j.texte)||parseTicketLines(j.texte,r.montant||parseNum($("eAmt").value)));
    // PDF (ou photo mal lue) : si les lignes ne collent pas au total, on demande à Gemini
    let chk=tkCheck(eTicket,(ia&&ia.head.montant)||r.montant);
    if(!ia&&j.iaDispo&&(img||!eTicket.length||(chk&&!chk.ok))){
      st.textContent=img?"Document joint. Lecture de la photo par Gemini (10 à 60 secondes)…":"Vérification des lignes par Gemini…";
      try{const k=await haPost({action:"ia",mime,data});const ia2=iaNorm(k.ia);const c2=ia2&&tkCheck(ia2.lignes,ia2.head.montant||r.montant);
        if(ia2&&(img||ia2.lignes.length)&&(img||!chk||!eTicket.length||(c2&&c2.ok))){ia=ia2;eTicket=ia2.lignes;chk=c2;}}
      catch(e){iaErr=e.message||String(e);}
    }
    if(ia){const keep=r.modele?{fournisseur:r.fournisseur,modele:r.modele}:{};r=Object.assign({},r,ia.head,keep);}
    if(!eTicket.length)eTicket=null;
    const isNew=!editing, done=[];
    if(r.montant&&(isNew||!parseNum($("eAmt").value))){$("eAmt").value=dec(r.montant);scanMark("eAmt");done.push(fm(r.montant));}
    if(isNew){$("eDep").checked=true;$("eDep").dispatchEvent(new Event("change",{bubbles:true}));}
    if(r.date&&isNew){$("eDate").value=r.date;scanMark("eDate");done.push(fdate(r.date));}
    if(r.fournisseur&&(isNew||!$("eDes").value.trim())){$("eDes").value=r.fournisseur+(r.facture?" - Facture "+r.facture:"");scanMark("eDes");done.push(r.fournisseur);}
    if(r.type){const o=[...$("eType").options].find(x=>x.value===r.type);if(o){$("eType").value=r.type;eTouched.add("type");scanMark("eType");}}
    if(r.modele){
      const m=r.modele;
      if(m.poste){const o=[...$("ePoste").options].find(x=>x.value===m.poste);if(o){$("ePoste").value=m.poste;eTouched.add("poste");scanMark("ePoste");}}
      if(!r.type&&m.type){const o=[...$("eType").options].find(x=>x.value===m.type);if(o)$("eType").value=m.type;}
    }
    $("eDes").dispatchEvent(new Event("input",{bubbles:true}));
    if(j.fichier){ePieces.push({n:j.fichier.nom,u:j.fichier.url,id:j.fichier.id,m:j.fichier.mime,t:"facture",d:today()});renderEPieces();}
    const via=ia?" par Gemini":"";
    const ctl=eTicket&&chk?(chk.ok?(Math.abs(chk.s-chk.tot)<0.05?` <span class="pos">Somme des lignes = total (${fm(chk.tot)}).</span>`:` <span class="pos">Somme des lignes ${fm(chk.s)} ≈ total ${fm(chk.tot)} (écart ${fm(Math.abs(chk.s-chk.tot))} : arrondis ou remise).</span>`):` <span class="neg">Somme des lignes ${fm(chk.s)} ≠ total ${fm(chk.tot)} : vérifiez les lignes (remise, ligne oubliée…).</span>`):"";
    const hint=iaErr&&img?` <span class="muted">Lecture par Gemini indisponible : ${esc(iaErr)}</span>`:"";
    const cp=eTicketTxt?` <button type="button" class="link small" data-etktxt>Copier le texte lu</button>`:"";
    st.className="msg ok";
    if(!isNew)st.innerHTML=(eTicket?`Ticket lu${via} : <b>${eTicket.length} ligne(s) d'articles</b>. Enregistrez : elles vous seront proposées pour le stock.`:"Ticket lu, mais aucune ligne d'article reconnue.")+ctl+hint+cp;
    else st.innerHTML=esc(done.length?`Lu${via} : ${done.join(" · ")}${r.sur===false?" (montant à vérifier)":""}. Vérifiez avant d'enregistrer ; le document est joint.`:"Aucun montant reconnu : complétez à la main. Le document est joint.")+(eTicket&&canStock()?` ${eTicket.length} ligne(s) d'articles lues : à l'enregistrement, elles vous seront proposées pour le stock.`:"")+ctl+hint+cp;
    if(renderEvChips)renderEvChips();
  }catch(e){st.className="msg err";st.textContent=e.message||String(e);}
}
$("eScan").onclick=()=>$("eScanF").click();
$("eScanS").addEventListener("click",e=>{if(e.target.closest("[data-etktxt]"))copyText(eTicketTxt||"(texte vide : le scan n'a rien pu lire)","Texte du ticket copié : collez-le dans la conversation pour améliorer la lecture.");});
$("eScanF").addEventListener("change",e=>{const f=e.target.files[0];e.target.value="";if(f)scanTicket(f);});
{const _o=openEcriture;openEcriture=function(id,preset){_o(id,preset);$("eScanS").hidden=true;const e=id&&editing;$("eScan").hidden=!!e&&((+e.recette||0)>0||!canStock());
  const lb=$("eScan").lastChild; if(lb&&lb.nodeType===3)lb.textContent=e?"Scanner le ticket pour lire les articles":"Scanner un ticket ou une facture";};}
{const _q=quick;quick=function(a){if(a==="scan"){_q("depense");setTimeout(()=>{},0);$("eScanF").click();return;}return _q(a);};}

