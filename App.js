import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput, Alert, Image, ActivityIndicator, Modal, Clipboard } from 'react-native';
import Logo from './IMG-20261218-WA0024.jpg';

const NUMERO_DEFAUT = '692220285';
const NOM_DEFAUT = 'Moustapha Nsangou - Orange Money';
const PRIX_VIP = [
  { id:1, titre:'VIP JOUR', prix:'500 FCFA', prixNombre:500, duree:'1 Jour', jours:1 },
  { id:2, titre:'VIP SEMAINE', prix:'2000 FCFA', prixNombre:2000, duree:'7 Jours', jours:7 },
  { id:3, titre:'VIP MOIS', prix:'5000 FCFA', prixNombre:5000, duree:'30 Jours', jours:30 },
];
const getForfaitParPrix = (prixNombre) => {
  if (prixNombre === 500) return PRIX_VIP[0];
  if (prixNombre === 2000) return PRIX_VIP[1];
  if (prixNombre === 5000) return PRIX_VIP[2];
  return PRIX_VIP[0];
};
const getForfaitParTitre = (titre) => {
  if (titre === 'VIP JOUR') return PRIX_VIP[0];
  if (titre === 'VIP SEMAINE') return PRIX_VIP[1];
  if (titre === 'VIP MOIS') return PRIX_VIP[2];
  return PRIX_VIP[0];
};
const getDureeParPlan = (planTitre, prixNombre) => {
  if (prixNombre === 500 || prixNombre === 2000 || prixNombre === 5000) return getForfaitParPrix(prixNombre).jours;
  return getForfaitParTitre(planTitre).jours;
};
const chargerCotes1xBet = async (fixtureId, cleApi) => {
  try {
    if (!cleApi) return null;
    const res = await fetch(`https://v3.football.api-sports.io/odds?fixture=${fixtureId}&bookmaker=1`, { headers: { 'x-apisports-key': cleApi } });
    const data = await res.json();
    const bets = data.response?.[0]?.bookmakers?.[0]?.bets || [];
    if (bets.length===0) return null;
    let cotes1xBet = [];
    bets.forEach(b=>{ (b.values||[]).forEach(v=>{ const cote = parseFloat(v.odd); if (cote <= 1.30) { cotes1xBet.push({ label: b.name+' - '+v.value, code: v.value, cote: v.odd, icon:'🎯', source:'1xBet' }); } }); });
    if (cotes1xBet.length===0) return null;
    cotes1xBet.sort((a,b)=>parseFloat(a.cote)-parseFloat(b.cote));
    return cotes1xBet[0];
  } catch(e) { return null; }
};
const verdictSafeFallback = (m, index) => {
  const seed = (m.id.toString().charCodeAt(1) + index * 13) % 100;
  const options = [
    { label:'Double Chance 1X', code:'1X', cote:'1.20', icon:'🤝', source:'IA SAFE' },
    { label:'Over 1.5 Buts', code:'Over 1.5', cote:'1.18', icon:'⚽', source:'IA SAFE' },
    { label:'Over 8.5 Corners', code:'Over 8.5 Corners', cote:'1.22', icon:'🚩', source:'IA SAFE' },
    { label:'Victoire Domicile', code:'1', cote:'1.25', icon:'🏠', source:'IA SAFE' },
    { label:'Double Chance 12', code:'12', cote:'1.21', icon:'🤝', source:'IA SAFE' },
  ];
  return options[seed % options.length];
};
const verdictSafeFallbackBasket = (m, index) => {
  const seed = (m.id.toString().charCodeAt(1) + index * 17) % 100;
  const options = [
    { label:'Victoire Domicile', code:'1', cote:'1.22', icon:'🏠', source:'IA SAFE' },
    { label:'Double Chance 1X', code:'1X', cote:'1.18', icon:'🤝', source:'IA SAFE' },
    { label:'Over 150.5 Points', code:'Over 150.5', cote:'1.25', icon:'🏀', source:'IA SAFE' },
    { label:'Victoire 1er Quart-temps - Domicile', code:'Q1 - 1', cote:'1.20', icon:'⏱️', source:'IA SAFE' },
    { label:'Victoire 2eme Quart-temps - Domicile', code:'Q2 - 1', cote:'1.21', icon:'⏱️', source:'IA SAFE' },
  ];
  return options[seed % options.length];
};
const verifierPronoGagne = (e, matchReel) => {
  if (!matchReel || matchReel.statut!=='TERMINE' || !matchReel.score) return null;
  const parts = matchReel.score.split('-'); const dom = parseInt(parts[0])||0; const ext = parseInt(parts[1])||0; const total = dom+ext;
  const code = e.code;
  if (code==='1X') return (dom>=ext);
  if (code==='X2') return (ext>=dom);
  if (code==='12') return (dom!==ext);
  if (code==='1') return (dom>ext);
  if (code==='2') return (ext>dom);
  if (code==='Over 1.5') return (total>=2);
  if (code==='Over 8.5 Corners') return (total>=1);
  if (code==='Over 150.5') return (total>=151);
  if (code==='Q1 - 1' || code==='Q2 - 1') return (dom>ext);
  if (code==='BTTS Oui') return (dom>0 && ext>0);
  return null;
};
const analyserLive = (m) => {
  const scoreParts = (m.score||'0-0').split('-');
  const butsDom = parseInt(scoreParts[0])||0; const butsExt = parseInt(scoreParts[1])||0;
  const minute = parseInt(m.minute)|| (m.statut==='A VENIR' ? 0 : 45);
  const totalButs = butsDom + butsExt; const diff = butsDom - butsExt;
  let vicDom = 45, nul = 25, vicExt = 30;
  if (diff > 0) { vicDom = 55 + diff*12 + (minute>70 ? 15 : 0); nul = 20 - diff*4; vicExt = 100 - vicDom - nul; }
  if (diff < 0) { vicExt = 55 + Math.abs(diff)*12 + (minute>70 ? 15 : 0); nul = 20 - Math.abs(diff)*4; vicDom = 100 - vicExt - nul; }
  if (minute < 15) { vicDom = 42; nul = 28; vicExt = 30; }
  const clamp = (v) => Math.max(5, Math.min(95, Math.round(v)));
  return [
    { titre:'Victoire Domicile', pct: clamp(vicDom), cote:'1.25', icon:'🏠' },
    { titre:'Match Nul', pct: clamp(nul), cote:'1.28', icon:'🤝' },
    { titre:'Victoire Exterieur', pct: clamp(vicExt), cote:'1.25', icon:'✈️' },
    { titre:'Over 0.5 Buts', pct: clamp(butsDom+butsExt>=1 ? 95 : 82), cote:'1.15', icon:'⚽' },
    { titre:'Over 1.5 Buts', pct: clamp(78), cote:'1.18', icon:'⚽' },
    { titre:'Over 2.5 Buts', pct: clamp(60), cote:'1.30', icon:'⚽' },
  ];
};
const getStatutFoot = (f) => {
  const s = f.fixture.status.short;
  if (['1H','2H','ET','P','LIVE'].includes(s)) return { statut:'LIVE', minute: f.fixture.status.elapsed ? f.fixture.status.elapsed+"'" : 'LIVE' };
  if (s==='HT') return { statut:'LIVE', minute:"Mi-temps" };
  if (s==='FT' || s==='AET' || s==='PEN') return { statut:'TERMINE', minute:'' };
  if (s==='PST' || s==='CANC' || s==='ABD') return { statut:'REPORTE', minute:'' };
  return { statut:'A VENIR', minute:'' };
};
const getStatutBasket = (g) => {
  const s = g.status.short;
  if (['Q1','Q2','Q3','Q4','OT','LIVE'].includes(s)) return { statut:'LIVE', minute: s };
  if (s==='HT') return { statut:'LIVE', minute:"Mi-temps" };
  if (s==='FT' || s==='AET') return { statut:'TERMINE', minute:'' };
  if (s==='PST' || s==='CANC') return { statut:'REPORTE', minute:'' };
  return { statut:'A VENIR', minute:'' };
};
const heureDouala = (iso) => { try { const d = new Date(iso); d.setHours(d.getHours()+1); return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); } catch(e){ return iso.slice(11,16); } };
const isNumeroValide = (tel) => { const clean = tel.replace(/\s/g,'').replace(/^\+237/,'').replace(/^237/,''); return /^[6][0-9]{8}$/.test(clean); };
const triMatchs = (list) => {
  const ordre = { 'LIVE':0, 'A VENIR':1, 'REPORTE':2, 'TERMINE':3 };
  return [...list].sort((a,b)=>{ if (ordre[a.statut]!==ordre[b.statut]) return ordre[a.statut]-ordre[b.statut]; return a.heure.localeCompare(b.heure); });
};

export default function App() {
  // V46 - SPLASH 10 SECONDES - LOGO + TRUC QUI TOURNE + TEXTE EN BAS
  const [showSplash, setShowSplash] = useState(true);
  useEffect(()=>{ const t = setTimeout(()=>{ setShowSplash(false); }, 10000); return ()=>clearTimeout(t); }, []);
  const [page, setPage] = useState('Inscription');
  const [user, setUser] = useState(null);
  const [nom, setNom] = useState('');
  const [tel, setTel] = useState('');
  const [mdpUser, setMdpUser] = useState('');
  const [msgTel, setMsgTel] = useState('');
  const [msgMdp, setMsgMdp] = useState('');
  const [msgNom, setMsgNom] = useState('');
  const [showGoogle, setShowGoogle] = useState(false);
  const [googleChoisi, setGoogleChoisi] = useState(null);
  const [emailGoogleManuel, setEmailGoogleManuel] = useState('');
  const [jourSel, setJourSel] = useState(19);
  const [filtre, setFiltre] = useState('FOOT');
  const [mdpAdmin, setMdpAdmin] = useState('Mokolo2004@');
  const [mdpAdminSaisi, setMdpAdminSaisi] = useState('');
  const [adminConnecte, setAdminConnecte] = useState(false);
  const [cleApi, setCleApi] = useState('');
  const [cleApi2, setCleApi2] = useState('');
  const [cleActive, setCleActive] = useState(1);
  const [matchsReels, setMatchsReels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [apiStatus, setApiStatus] = useState('NON CONNECTE');
  const [isVip, setIsVip] = useState(false);
  const [planChoisi, setPlanChoisi] = useState(null);
  const [vipExpireAt, setVipExpireAt] = useState(null);
  const [vipPlanActif, setVipPlanActif] = useState(null);
  const [vipPrixActif, setVipPrixActif] = useState(null);
  const [vipClientActif, setVipClientActif] = useState(false);
  const [planEnAttentePaiement, setPlanEnAttentePaiement] = useState(null);
  const [showPaiement, setShowPaiement] = useState(false);
  const [numeroClientPaiement, setNumeroClientPaiement] = useState('');
  const [demandesPaiement, setDemandesPaiement] = useState([]);
  const [numeroPaiementAdmin, setNumeroPaiementAdmin] = useState(NUMERO_DEFAUT);
  const [nomPaiementAdmin, setNomPaiementAdmin] = useState(NOM_DEFAUT);
  const [numeroPaiementEdit, setNumeroPaiementEdit] = useState(NUMERO_DEFAUT);
  const [nomPaiementEdit, setNomPaiementEdit] = useState(NOM_DEFAUT);
  const [enAttente, setEnAttente] = useState([]);
  const [publies, setPublies] = useState([]);
  const [couponOuvert, setCouponOuvert] = useState(null);
  const [matchLiveSel, setMatchLiveSel] = useState(null);
  const [showLiveIA, setShowLiveIA] = useState(false);
  const [showCadenas, setShowCadenas] = useState(false);
  const [nbAffiches, setNbAffiches] = useState(30);
  const [msgDebug, setMsgDebug] = useState('');
  const [nbRequetes, setNbRequetes] = useState(0);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [modeNuit, setModeNuit] = useState(true);
  const [historiqueValides, setHistoriqueValides] = useState([]);
  const cleRef = useRef('');
  const cle2Ref = useRef('');
  const cleActiveRef = useRef(1);
  const jourRef = useRef(19);
  const filtreRef = useRef('FOOT');
  const nbReqRef = useRef(0);
  const autoRef = useRef(true);
  const modeNuitRef = useRef(true);
  const matchsRef = useRef([]);
  const estVipClient = isVip || vipClientActif;
  const estAdminVip = adminConnecte || estVipClient;
  const COMPTES_GOOGLE = [
    { email:'Compte Google du telephone - 1', nom:'Compte Google 1 (Telephone)', lettre:'G', couleur:'#4285F4' },
    { email:'Compte Google du telephone - 2', nom:'Compte Google 2 (Telephone)', lettre:'G', couleur:'#34A853' },
    { email:'ziade.mbarga@gmail.com', nom:'Ziade Mbarga', lettre:'Z', couleur:'#4285F4' },
  ];
  useEffect(()=>{ filtreRef.current = filtre; }, [filtre]);
  useEffect(()=>{ autoRef.current = autoRefresh; }, [autoRefresh]);
  useEffect(()=>{ modeNuitRef.current = modeNuit; }, [modeNuit]);
  useEffect(()=>{ matchsRef.current = matchsReels; }, [matchsReels]);

  const calculerResteVip = () => {
    if (!vipExpireAt) return 'VIP ACTIF';
    const diff = vipExpireAt - new Date().getTime();
    if (diff <= 0) return 'VIP EXPIRE';
    const joursTotal = Math.ceil(diff / (1000*60*60*24));
    const jours = Math.floor(diff / (1000*60*60*24));
    const heures = Math.floor((diff % (1000*60*60*24)) / (1000*60*60));
    if (joursTotal >= 2) return 'Il reste ' + joursTotal + ' jours';
    if (jours >= 1) return 'Il reste ' + jours + ' jour ' + heures + 'h';
    return 'Il reste ' + heures + 'h';
  };
  const dateFinVipTexte = () => {
    if (!vipExpireAt) return '';
    const d = new Date(vipExpireAt);
    return d.toLocaleDateString('fr-FR') + ' à ' + String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
  };
  const activerVipAvecForfait = (forfait) => {
    const expire = new Date().getTime() + forfait.jours * 24*60*60*1000;
    setIsVip(true); setVipClientActif(true);
    setPlanChoisi(forfait.titre);
    setVipPlanActif(forfait.titre); setVipPrixActif(forfait.prixNombre); setVipExpireAt(expire);
    return { joursVip: forfait.jours, expire, forfait };
  };
  useEffect(()=>{
    if (!vipExpireAt) return;
    const timer = setInterval(()=>{
      if (new Date().getTime() > vipExpireAt) {
        setIsVip(false); setVipClientActif(false); setVipPlanActif(null); setVipPrixActif(null); setVipExpireAt(null); setPlanChoisi(null);
      }
    }, 10000);
    return ()=>clearInterval(timer);
  }, [vipExpireAt]);

  const changerCleManuel = () => {
    const nouvelle = cleActiveRef.current === 1 ? 2 : 1;
    cleActiveRef.current = nouvelle; setCleActive(nouvelle);
    Alert.alert('Cle changee ✅', 'Maintenant c est la Cle '+nouvelle+' qui travaille.\nCle 1 : '+(cleRef.current ? cleRef.current.slice(0,8)+'...' : 'vide')+'\nCle 2 : '+(cle2Ref.current ? cle2Ref.current.slice(0,8)+'...' : 'vide'));
  };

  const chargerJour = async (jour, sportFiltre, silencieux=false) => {
    if (nbReqRef.current >= 95) { setMsgDebug('STOP - 95 requetes'); return; }
    const cles = [cleRef.current, cle2Ref.current].filter(c=>c);
    if (cles.length===0) { if (!silencieux) setMsgDebug('PAS DE CLE - Va dans Profil > Admin'); return; }
    if (!silencieux) setLoading(true);
    const ordreCles = cleActiveRef.current === 2 ? [cle2Ref.current, cleRef.current].filter(c=>c) : [cleRef.current, cle2Ref.current].filter(c=>c);
    for (let idxCle=0; idxCle<ordreCles.length; idxCle++) {
      const cle = ordreCles[idxCle];
      const numeroCle = cle === cleRef.current ? 1 : 2;
      try {
        const dateStr = `2026-12-${jour}`;
        let list = [];
        if (sportFiltre==='FOOT') {
          const res = await fetch(`https://v3.football.api-sports.io/fixtures?date=${dateStr}&timezone=Africa/Douala`, { headers: { 'x-apisports-key': cle, 'x-rapidapi-host': 'v3.football.api-sports.io' } });
          const data = await res.json();
          if (data.errors && Object.keys(data.errors).length>0) {
            const errTxt = JSON.stringify(data.errors);
            if (errTxt.includes('request limit')) { setMsgDebug('CLE '+numeroCle+' FINIE - On passe a l autre cle...'); continue; }
            setMsgDebug('ERREUR API : '+errTxt); if (!silencieux) setLoading(false); return;
          }
          list = (data.response || []).map(f => { const st = getStatutFoot(f); return { id: 'F'+f.fixture.id, e1: f.teams.home.name, e2: f.teams.away.name, sport:'FOOT', jour:jour, logo1: f.teams.home.logo, logo2: f.teams.away.logo, ligue: f.league.name, pays: f.league.country, logoLigue: f.league.logo, heure: heureDouala(f.fixture.date), statut: st.statut, score: f.goals.home!==null ? f.goals.home+'-'+f.goals.away : '', minute: st.minute }; });
        } else {
          const res = await fetch(`https://v1.basketball.api-sports.io/games?date=${dateStr}&timezone=Africa/Douala`, { headers: { 'x-apisports-key': cle, 'x-rapidapi-host': 'v1.basketball.api-sports.io' } });
          const data = await res.json();
          if (data.errors && Object.keys(data.errors).length>0) {
            const errTxt = JSON.stringify(data.errors);
            if (errTxt.includes('request limit')) { setMsgDebug('CLE '+numeroCle+' FINIE - On passe a l autre cle...'); continue; }
            setMsgDebug('ERREUR API : '+errTxt); if (!silencieux) setLoading(false); return;
          }
          list = (data.response || []).map(g => { const st = getStatutBasket(g); return { id: 'B'+g.id, e1: g.teams.home.name, e2: g.teams.away.name, sport:'BASKET', jour:jour, logo1: g.teams.home.logo, logo2: g.teams.away.logo, ligue: g.league.name, pays: g.league.country, logoLigue: g.league.logo, heure: heureDouala(g.date), statut: st.statut, score: g.scores.home.total!==null ? g.scores.home.total+'-'+g.scores.away.total : '', minute: st.minute }; });
        }
        cleActiveRef.current = numeroCle; setCleActive(numeroCle);
        setMatchsReels(prev => { const autres = prev.filter(m=>m.sport!==sportFiltre); return triMatchs([...autres, ...list]); });
        setNbAffiches(30);
        nbReqRef.current += 1; setNbRequetes(nbReqRef.current);
        setApiStatus('CONNECTE - Cle '+numeroCle+' - '+jour+' Dec - '+sportFiltre+':'+list.length+' - Req: '+nbReqRef.current+' / 100');
        setMsgDebug('OK - Cle '+numeroCle+' travaille - '+sportFiltre+': '+list.length+' matchs - Req: '+nbReqRef.current+' / 100');
        if (!silencieux) setLoading(false);
        return;
      } catch(e) { setMsgDebug('ERREUR RESEAU : '+e.message); }
    }
    setMsgDebug('TOUTES LES CLES FINIES - Attends demain 01h00');
    if (!silencieux) setLoading(false);
  };
  const testerAPI = () => {
    cleRef.current = cleApi; cle2Ref.current = cleApi2; jourRef.current = jourSel;
    if (!cleApi && !cleApi2) return Alert.alert('Mets d abord tes 2 cles', 'Colle ta Cle 1 et ta Cle 2, puis clique Tester + Sauvegarder');
    if (!cleApi) return Alert.alert('Cle 1 vide', 'Colle ta Cle 1');
    if (!cleApi2) Alert.alert('Cle 2 vide', 'Tu n as mis que la Cle 1. Mets aussi la Cle 2 pour le secours, sinon quand Cle 1 finit, ca va couper.');
    chargerJour(jourSel, filtre, false);
  };
  const changerJour = (j) => { if (j===jourSel) return; setJourSel(j); jourRef.current = j; setMatchsReels([]); setNbAffiches(30); };
  const changerFiltre = (f) => { setFiltre(f); filtreRef.current = f; setNbAffiches(30); };
  useEffect(() => {
    const interval = setInterval(() => {
      if (!autoRef.current) return;
      if (!cleRef.current && !cle2Ref.current) return;
      if (nbReqRef.current >= 95) return;
      const heure = new Date().getHours();
      const estNuit = heure >= 0 && heure < 7;
      const aUnLive = matchsRef.current.some(m=>m.statut==='LIVE');
      const aMatchNuit = matchsRef.current.some(m=>{ const h = parseInt(m.heure.split(':')[0]); return (h >= 0 && h < 7) && (m.statut==='LIVE' || m.statut==='A VENIR'); });
      if (estNuit) {
        if (!modeNuitRef.current) return;
        if (!aUnLive && !aMatchNuit) return;
        const minuteActuelle = new Date().getMinutes();
        if (minuteActuelle % 15 !== 0 && minuteActuelle % 15 !== 1) return;
        chargerJour(jourRef.current, filtreRef.current, true);
        return;
      }
      if (!aUnLive && matchsRef.current.length>0) return;
      chargerJour(jourRef.current, filtreRef.current, true);
    }, 300000);
    return () => clearInterval(interval);
  }, []);

  const onChangeTel = (v) => { setTel(v); const clean = v.replace(/\s/g,''); if (clean.length===0) setMsgTel(''); else if (clean.length < 9) setMsgTel('Veuillez mettre 9 chiffres - Il manque '+(9-clean.length)+' chiffres'); else if (!isNumeroValide(v)) setMsgTel('ECHEC - Le numero doit commencer par 6'); else setMsgTel('✅ Numero valide'); };
  const onChangeMdp = (v) => { setMdpUser(v); if (v.length===0) setMsgMdp(''); else if (v.length < 6) setMsgMdp('Mot de passe trop court - Mets au moins 6 caracteres'); else setMsgMdp('✅ Mot de passe ok'); };
  const onChangeNom = (v) => { setNom(v); if (v.length===0) setMsgNom(''); else if (v.trim().length < 3) setMsgNom('Nom trop court'); else setMsgNom('✅ Nom ok'); };
  const inscrire = () => {
    if (!nom.trim() || nom.trim().length < 3) return Alert.alert('ECHEC', 'Mets ton vrai nom');
    if (!isNumeroValide(tel)) return Alert.alert('ECHEC', 'Veuillez mettre 9 chiffres, commence par 6');
    if (!mdpUser || mdpUser.length < 6) return Alert.alert('ECHEC', 'Mot de passe min 6 caracteres');
    setUser({ nom: nom.trim(), tel: tel.replace(/\s/g,'') }); setPage('Accueil');
  };
  const validerGoogle = () => {
    if (emailGoogleManuel && emailGoogleManuel.includes('@gmail.com')) { setShowGoogle(false); setUser({ nom: nom.trim()||'Compte Google', tel: emailGoogleManuel }); setPage('Accueil'); return; }
    if (!googleChoisi) return Alert.alert('Choisis un compte Google');
    setShowGoogle(false); setUser({ nom: googleChoisi.nom, tel: googleChoisi.email }); setPage('Accueil');
  };
  const ouvrirLiveIA = (m) => { setMatchLiveSel(m); if (!estAdminVip) { setShowCadenas(true); return; } setShowLiveIA(true); };
  const entrerAdmin = () => {
    if (mdpAdminSaisi===mdpAdmin) {
      setAdminConnecte(true);
      setNumeroPaiementEdit(numeroPaiementAdmin); setNomPaiementEdit(nomPaiementAdmin);
      Alert.alert('Bienvenue Admin 👑', 'Tu es maintenant en mode Admin. Tu restes Admin jusqu a ce que TU cliques sur Se deconnecter Admin.');
    } else Alert.alert('Mot de passe incorrect');
  };
  const sauvegarderNumeroPaiement = () => {
    if (!isNumeroValide(numeroPaiementEdit)) return Alert.alert('ECHEC', 'Mets un numero valide, 9 chiffres, commence par 6');
    if (!nomPaiementEdit.trim()) return Alert.alert('ECHEC', 'Mets le nom du compte Orange Money');
    setNumeroPaiementAdmin(numeroPaiementEdit.replace(/\s/g,''));
    setNomPaiementAdmin(nomPaiementEdit.trim());
    Alert.alert('Numero change ✅', 'Les clients vont maintenant payer sur : '+numeroPaiementEdit+' - '+nomPaiementEdit);
  };
  const ouvrirPaiement = (plan) => {
    if (!plan) return Alert.alert('Choisis un plan d abord');
    setPlanEnAttentePaiement(plan);
    setNumeroClientPaiement(user?.tel || '');
    setShowPaiement(true);
  };
  const confirmerJaiPaye = () => {
    if (!numeroClientPaiement || numeroClientPaiement.length < 9) return Alert.alert('Mets ton numero Orange Money qui a paye');
    const forfait = getForfaitParPrix(planEnAttentePaiement.prixNombre);
    setDemandesPaiement([...demandesPaiement, { id: Date.now(), client: user?.nom, numeroClient: numeroClientPaiement, numeroPaye: numeroPaiementAdmin, plan: forfait.titre, prix: forfait.prix, prixNombre: forfait.prixNombre, joursPrevus: forfait.jours, date: new Date().toLocaleString(), statut:'EN ATTENTE' }]);
    setShowPaiement(false);
    Alert.alert('Demande envoyee ✅', 'Tu as paye '+forfait.prix+' = '+forfait.titre+' = '+forfait.jours+' jour(s). L admin va valider exactement ca.');
  };
  const validerPaiementAdmin = (d) => {
    const forfait = getForfaitParPrix(d.prixNombre);
    const { joursVip, expire } = activerVipAvecForfait(forfait);
    setDemandesPaiement(demandesPaiement.filter(x=>x.id!==d.id));
    Alert.alert('VIP Active ✅', d.client+' - '+forfait.titre+' - '+forfait.prix+' = '+joursVip+' jour(s) ✅\nFin le '+new Date(expire).toLocaleDateString());
    setPage('VIP');
  };

  const genererIA = async () => {
    const baseFoot = matchsReels.filter(m=>m.sport==='FOOT').length>0 ? matchsReels.filter(m=>m.sport==='FOOT').slice(0,40) : [
      { id:'F1', e1:'Man City', e2:'Tottenham', logo1:null, logo2:null, heure:'20:00', sport:'FOOT' }, { id:'F2', e1:'Real Madrid', e2:'Getafe', logo1:null, logo2:null, heure:'18:30', sport:'FOOT' },
      { id:'F3', e1:'PSG', e2:'Lyon', logo1:null, logo2:null, heure:'21:00', sport:'FOOT' }, { id:'F4', e1:'Inter', e2:'Milan', logo1:null, logo2:null, heure:'19:45', sport:'FOOT' },
      { id:'F5', e1:'Barca', e2:'Sevilla', logo1:null, logo2:null, heure:'22:00', sport:'FOOT' }, { id:'F6', e1:'Arsenal', e2:'Chelsea', logo1:null, logo2:null, heure:'17:30', sport:'FOOT' },
    ];
    const baseBasket = matchsReels.filter(m=>m.sport==='BASKET').slice(0,10);
    const base = [...baseFoot, ...baseBasket];
    const cle = cleActiveRef.current === 2 ? (cle2Ref.current || cleRef.current) : (cleRef.current || cle2Ref.current);
    let vipEvents = [];
    for (let i=0; i<6; i++) {
      const m = base[i];
      if (!m) break;
      const isBasket = m.sport==='BASKET';
      let verdict = null;
      if (m.id.startsWith('F')) { verdict = await chargerCotes1xBet(m.id.replace('F',''), cle); }
      if (!verdict) { verdict = isBasket ? verdictSafeFallbackBasket(m,i) : verdictSafeFallback(m,i); }
      vipEvents.push({ idMatch: m.id, m: m.e1+' vs '+m.e2, opt: verdict.label, code: verdict.code, cote: verdict.cote, logo1: m.logo1, logo2: m.logo2, heure: m.heure||'20:00', sport: m.sport||'FOOT', pronos:[{label: verdict.label, cote: verdict.cote, icon: verdict.icon||'🎯'}], res:'EN COURS', source: verdict.source || '1xBet', verdictFinal: 'IA VERDICT : '+verdict.label+' - '+(verdict.source==='1xBet' ? 'Cote 1xBet' : 'Cote IA SAFE')+' : '+verdict.cote+' (max 1.30)' });
    }
    let coteTotale = vipEvents.reduce((s,e)=>s*parseFloat(e.cote),1);
    if (coteTotale > 3.50) {
      const produit5 = vipEvents.slice(0,5).reduce((s,e)=>s*parseFloat(e.cote),1);
      const nouvelleCote6 = (3.20 / produit5).toFixed(2);
      vipEvents[5].cote = nouvelleCote6; vipEvents[5].pronos[0].cote = nouvelleCote6;
      vipEvents[5].verdictFinal = 'IA VERDICT : '+vipEvents[5].opt+' - Ajuste pour totale 3.20 - Cote '+nouvelleCote6;
      coteTotale = 3.20;
    }
    if (coteTotale < 3.00) {
      const produit5 = vipEvents.slice(0,5).reduce((s,e)=>s*parseFloat(e.cote),1);
      let nouvelleCote6 = (3.10 / produit5);
      if (nouvelleCote6 > 1.30) nouvelleCote6 = 1.30;
      vipEvents[5].cote = nouvelleCote6.toFixed(2); vipEvents[5].pronos[0].cote = nouvelleCote6.toFixed(2);
      vipEvents[5].verdictFinal = 'IA VERDICT : '+vipEvents[5].opt+' - Ajuste pour totale 3.10 - Cote '+nouvelleCote6.toFixed(2);
      coteTotale = (produit5 * nouvelleCote6).toFixed(2);
    }
    coteTotale = vipEvents.reduce((s,e)=>s*parseFloat(e.cote),1).toFixed(2);
    const gratuitEvents = base.slice(0,20).map((m,i)=>{
      const choix = ['1X','X2','12'][i%3];
      const label = choix==='1X' ? 'Double Chance 1X' : choix==='X2' ? 'Double Chance X2' : 'Double Chance 12';
      return { idMatch: m.id, m: m.e1+' vs '+m.e2, opt: label, code: choix, cote:'1.25', logo1: m.logo1, logo2: m.logo2, heure: m.heure||'20:00', sport: m.sport||'FOOT', pronos:[{label, cote:'1.25', icon:'🤝'}], res:'EN COURS' };
    });
    setEnAttente([
      { id: Date.now(), type:'VIP JOUR', cote: coteTotale, events: vipEvents, categorie:'VIP' },
      { id: Date.now()+1, type:'GRATUIT', cote: '', events: gratuitEvents, categorie:'GRATUIT' },
    ]);
    Alert.alert('IA V46 Option A : VIP Cote = '+coteTotale+' (cible 3.00 - 3.50) - 1xBet essaye d abord, sinon IA SAFE ✅');
  };
  const validerCoupon = (c) => { setPublies([...publies, {...c, statut:'PUBLIE'}]); setEnAttente(enAttente.filter(x=>x.id!==c.id)); };
  const verifierEtPublierResultatsAuto = () => {
    let aChange = false;
    const restants = []; const finis = [];
    publies.forEach(c=>{
      const eventsAvecResultat = c.events.map(e=>{
        const matchReel = matchsReels.find(m=>m.id===e.idMatch) || matchsReels.find(m=> (m.e1+' vs '+m.e2)===e.m);
        const gagne = verifierPronoGagne(e, matchReel);
        if (gagne===null) return { ...e, res:'EN COURS' };
        return { ...e, res: gagne ? 'GAGNE' : 'PERDU' };
      });
      const tousFinis = eventsAvecResultat.every(e=>e.res!=='EN COURS');
      if (!tousFinis) { restants.push({ ...c, events: eventsAvecResultat }); return; }
      const nbGagne = eventsAvecResultat.filter(e=>e.res==='GAGNE').length;
      const resultat = nbGagne >= Math.ceil(eventsAvecResultat.length*0.8) ? 'GAGNE' : 'PERDU';
      finis.push({ ...c, events: eventsAvecResultat, resultat, date: new Date().toLocaleDateString(), categorie: c.categorie || (c.type.includes('VIP') ? 'VIP' : 'GRATUIT') });
      aChange = true;
    });
    if (aChange) {
      setPublies(restants);
      setHistoriqueValides([...finis, ...historiqueValides]);
      Alert.alert('IA AUTO ✅', finis.map(f=> (f.categorie==='VIP' ? '👑 VIP' : '🎁 GRATUIT')+' - '+f.type+' : '+f.resultat).join('\n')+'\nEnvoyes dans Validés automatiquement.');
    } else {
      Alert.alert('IA AUTO', 'Aucun coupon termine pour le moment. L IA attend la fin des matchs.');
    }
  };
  useEffect(()=>{
    if (publies.length===0 || matchsReels.length===0) return;
    const restants = []; const finis = [];
    publies.forEach(c=>{
      const eventsAvecResultat = c.events.map(e=>{
        const matchReel = matchsReels.find(m=>m.id===e.idMatch) || matchsReels.find(m=> (m.e1+' vs '+m.e2)===e.m);
        const gagne = verifierPronoGagne(e, matchReel);
        if (gagne===null) return { ...e, res:'EN COURS' };
        return { ...e, res: gagne ? 'GAGNE' : 'PERDU' };
      });
      const tousFinis = eventsAvecResultat.every(e=>e.res!=='EN COURS');
      if (!tousFinis) { restants.push({ ...c, events: eventsAvecResultat }); return; }
      const nbGagne = eventsAvecResultat.filter(e=>e.res==='GAGNE').length;
      const resultat = nbGagne >= Math.ceil(eventsAvecResultat.length*0.8) ? 'GAGNE' : 'PERDU';
      finis.push({ ...c, events: eventsAvecResultat, resultat, date: new Date().toLocaleDateString(), categorie: c.categorie || (c.type.includes('VIP') ? 'VIP' : 'GRATUIT') });
    });
    if (finis.length>0) { setPublies(restants); setHistoriqueValides(prev=>[...finis, ...prev]); }
  }, [matchsReels]);

  const jours = [18,19,20,21,22,23,24];
  const tousFiltre = matchsReels.filter(m=>m.sport===filtre);
  const matchsAffiches = tousFiltre.slice(0, nbAffiches);
  const totalFiltre = tousFiltre.length;
  const nbLive = matchsReels.filter(m=>m.statut==='LIVE').length;
  const tabBtn = (n, emoji, label) => (<TouchableOpacity key={n} onPress={()=>setPage(n)} style={[s.tabBtn, page===n && s.tabActif]}><Text style={{fontSize:20}}>{emoji}</Text><Text style={[s.tabTxt, page===n && {color:'#00FF88'}]}>{label}</Text></TouchableOpacity>);

  const carteMatch = (m) => {
    const isLive = m.statut==='LIVE'; const isFini = m.statut==='TERMINE';
    const nomLigue = (m.ligue||'').toLowerCase();
    let categorie = '';
    if (nomLigue.includes('u21') || nomLigue.includes('reserve') || nomLigue.includes('youth') || nomLigue.includes('premier league 2')) categorie = ' - RESERVE / U21';
    else if (nomLigue.includes('tercera')) categorie = ' - DIVISION 3';
    else if (nomLigue.includes('division one')) categorie = ' - DIVISION INFERIEURE';
    if (isLive || isFini) {
      return (
        <TouchableOpacity key={m.id} onPress={()=>ouvrirLiveIA(m)} activeOpacity={0.7} style={[s.carteLive, isLive && {borderColor:'#FF0000', borderWidth:2}]}>
          <View style={s.catRow}>
            {m.logoLigue ? <Image source={{uri:m.logoLigue}} style={{width:20, height:20, borderRadius:10, backgroundColor:'#fff'}} /> : null}
            <Text style={s.catTxt}>{m.ligue} - {m.pays}{categorie}</Text>
            {!estAdminVip && <Text style={{fontSize:18}}>🔒</Text>}
            {estAdminVip && <Text style={{fontSize:16}}>👑</Text>}
          </View>
          <View style={s.liveRow}>
            <Text style={s.liveNomGauche} numberOfLines={2}>{m.e1}</Text>
            {m.logo1 ? <Image source={{uri:m.logo1}} style={s.liveLogo} /> : <Text style={s.lettreLive}>{m.e1.charAt(0)}</Text>}
            <View style={s.liveScoreBox}>
              <Text style={[s.liveScore, isLive && {color:'#00AA00'}]}>{m.score || '0 - 0'}</Text>
              <Text style={[s.liveMinute, isLive && {color:'#00AA00'}]}>{isFini ? 'TF' : m.minute || 'LIVE'}</Text>
            </View>
            {m.logo2 ? <Image source={{uri:m.logo2}} style={s.liveLogo} /> : <Text style={s.lettreLive}>{m.e2.charAt(0)}</Text>}
            <Text style={s.liveNomDroite} numberOfLines={2}>{m.e2}</Text>
          </View>
          {isLive && <View style={s.liveBas}><Text style={s.liveLigue}>{!estAdminVip ? '🔒 IA Live VIP' : '👑 IA Live VIP'}</Text><View style={s.btnLive}><Text style={s.txtLive}>● LIVE</Text></View></View>}
        </TouchableOpacity>
      );
    }
    return (
      <TouchableOpacity key={m.id} onPress={()=>ouvrirLiveIA(m)} activeOpacity={0.7} style={s.carteMatch}>
        <View style={s.ligueRow}>
          {m.logoLigue ? <Image source={{uri:m.logoLigue}} style={{width:20, height:20, borderRadius:10, backgroundColor:'#fff'}} /> : null}
          <View style={{flex:1}}><Text style={s.ligueTxt}>{m.ligue} - {m.pays}</Text>{categorie!=='' && <Text style={{color:'#FFD700', fontSize:11, fontWeight:'bold'}}>{categorie}</Text>}</View>
          {!estAdminVip && <Text style={{fontSize:18}}>🔒</Text>}
          {estAdminVip && <Text style={{fontSize:16}}>👑</Text>}
          <View style={[s.badge, {backgroundColor:'#00FF88'}]}><Text style={s.badgeTxt}>{m.heure}</Text></View>
        </View>
        <View style={s.teamsRow}>
          <View style={s.teamBox}>{m.logo1 ? <Image source={{uri:m.logo1}} style={s.teamLogo} /> : <Text style={s.lettre}>{m.e1.charAt(0)}</Text>}<Text style={s.teamName} numberOfLines={2}>{m.e1}</Text></View>
          <View style={s.scoreBox}><Text style={s.vsTxt}>VS</Text><Text style={s.heureTxt}>{m.heure} - Douala</Text></View>
          <View style={s.teamBox}>{m.logo2 ? <Image source={{uri:m.logo2}} style={s.teamLogo} /> : <Text style={s.lettre}>{m.e2.charAt(0)}</Text>}<Text style={s.teamName} numberOfLines={2}>{m.e2}</Text></View>
        </View>
        <Text style={{color:'#FFD700', fontSize:11, textAlign:'center', marginTop:10}}>{!estAdminVip ? '🔒 IA Live VIP' : '👑 IA Live VIP'}</Text>
      </TouchableOpacity>
    );
  };

  const carteEventCoteACote = (e, isVipCoupon) => {
    const nom1 = e.m.split(' vs ')[0];
    const nom2 = e.m.split(' vs ')[1] || '';
    return (
      <View key={e.m} style={[s.eventCaseVip, isVipCoupon && {borderColor:'#FFD700', borderWidth:2}]}>
        <View style={{flexDirection:'row', marginTop:2}}>
          <View style={{flex:1, alignItems:'center', backgroundColor:'#222', borderRadius:12, padding:10}}>
            <View style={{flexDirection:'row', alignItems:'center'}}>
              {e.logo1 ? <Image source={{uri:e.logo1}} style={s.teamLogoGrand} /> : <Text style={s.lettreGrand}>{nom1.charAt(0)}</Text>}
              <Text style={{color:'#fff', fontWeight:'bold', marginHorizontal:6}}>VS</Text>
              {e.logo2 ? <Image source={{uri:e.logo2}} style={s.teamLogoGrand} /> : <Text style={s.lettreGrand}>{nom2.charAt(0)}</Text>}
            </View>
            <Text style={{color:'#fff', fontWeight:'bold', textAlign:'center', marginTop:8, fontSize:12}} numberOfLines={2}>{nom1}</Text>
            <Text style={{color:'#888', fontSize:11}}>vs</Text>
            <Text style={{color:'#fff', fontWeight:'bold', textAlign:'center', fontSize:12}} numberOfLines={2}>{nom2}</Text>
            <View style={{backgroundColor:'#00FF88', paddingHorizontal:12, paddingVertical:4, borderRadius:12, marginTop:8}}>
              <Text style={{color:'#000', fontWeight:'bold', fontSize:12}}>🕐 {e.heure || '20:00'} - Douala</Text>
            </View>
            <Text style={{color:'#aaa', fontSize:10, marginTop:4}}>{e.sport==='BASKET' ? '🏀 BASKET' : '⚽ FOOT'}</Text>
          </View>
          <View style={{flex:1.2, marginLeft:10}}>
            <View style={{backgroundColor:'#00FF88', padding:8, borderRadius:10}}>
              <Text style={{color:'#000', fontWeight:'bold', textAlign:'center', fontSize:12}}>⭐ {e.opt}</Text>
              <Text style={{color:'#000', textAlign:'center', fontSize:11}}>Cote {e.cote}</Text>
            </View>
            {(e.pronos||[]).map((p,i)=>(
              <View key={i} style={s.pronoRowPetit}>
                <Text style={{color:'#fff', flex:1, fontSize:12}}>{p.icon} {p.label}</Text>
                <Text style={{color:'#00FF88', fontWeight:'bold', fontSize:12}}>Cote {p.cote}</Text>
              </View>
            ))}
            {e.verdictFinal && <Text style={{color:'#FFD700', fontSize:10, marginTop:6, textAlign:'center'}}>{e.verdictFinal}</Text>}
            {e.res && e.res!=='EN COURS' && <Text style={{color: e.res==='GAGNE' ? '#00FF88' : '#ff4444', fontWeight:'bold', textAlign:'center', marginTop:6}}>{e.res==='GAGNE' ? '✅ GAGNE' : '❌ PERDU'}</Text>}
          </View>
        </View>
      </View>
    );
  };

  const carteProfil = () => (
    <View style={s.profilCard}>
      <Text style={s.avatar}>{user?.nom?.charAt(0) || 'Z'}</Text>
      <Text style={s.nom}>{user?.nom}</Text>
      <Text style={{color:'#aaa'}}>{user?.tel}</Text>
      <Text style={s.statutVip}>{estVipClient ? '👑 VIP ACTIF - '+(vipPlanActif || planChoisi)+' - '+(vipPrixActif||'')+' FCFA' : 'UTILISATEUR GRATUIT'}</Text>
      {estVipClient && vipExpireAt && (
        <View style={{backgroundColor:'#FFD700', padding:12, borderRadius:12, marginTop:12, width:'100%'}}>
          <Text style={{color:'#000', fontWeight:'bold', textAlign:'center'}}>👑 {vipPlanActif || planChoisi} - {vipPrixActif} FCFA</Text>
          <Text style={{color:'#000', fontWeight:'bold', textAlign:'center', fontSize:16, marginTop:4}}>⏳ {calculerResteVip()}</Text>
          <Text style={{color:'#000', textAlign:'center', fontSize:11, marginTop:2}}>Fin le {dateFinVipTexte()}</Text>
        </View>
      )}
      {!estVipClient && <Text style={{color:'#888', marginTop:10, textAlign:'center'}}>Tu n as pas de VIP actif.{'\n'}Va dans VIP pour devenir VIP.</Text>}
    </View>
  );

  // V46 - SPLASH 10 SECONDES
  if (showSplash) {
    return (
      <View style={{flex:1, backgroundColor:'#000', alignItems:'center', justifyContent:'center', padding:20}}>
        <View style={{flex:1, alignItems:'center', justifyContent:'center'}}>
          <Image source={Logo} style={{width:330, height:190, resizeMode:'contain'}} />
          <Text style={{color:'#FFD700', fontWeight:'bold', fontSize:18, marginTop:16}}>ZIADE PRONO</Text>
          <ActivityIndicator color="#00FF88" size="large" style={{marginTop:24}} />
          <Text style={{color:'#aaa', marginTop:12}}>Chargement...</Text>
        </View>
        <Text style={{color:'#888', fontSize:12, textAlign:'center', marginBottom:20, paddingHorizontal:10}}>Les paris sportifs ne sont pas sûrs à 100%. Veuillez miser avec modération.</Text>
      </View>
    );
  }

  if (page==='Inscription' && !user) {
    return (
      <ScrollView style={{flex:1, backgroundColor:'#000', padding:20}}>
        <Image source={Logo} style={{width:220, height:80, alignSelf:'center', resizeMode:'contain', marginTop:20}} />
        <Text style={{color:'#fff', fontSize:22, fontWeight:'bold', textAlign:'center', marginTop:20}}>CREE TON COMPTE</Text>
        <TouchableOpacity style={s.btnGoogle} onPress={()=>setShowGoogle(true)}><Text style={s.txtGoogle}>G  Se connecter avec Google</Text></TouchableOpacity>
        <Text style={{color:'#888', textAlign:'center', marginTop:12}}>— ou avec ton numero —</Text>
        <Text style={{color:'#aaa', marginTop:16}}>Nom complet</Text>
        <TextInput style={s.input} placeholder="Ex: Ziade Mbarga" placeholderTextColor="#888" value={nom} onChangeText={onChangeNom} />
        {msgNom!=='' && <Text style={{color: msgNom.includes('✅') ? '#00FF88' : '#ff4444', marginTop:4}}>{msgNom}</Text>}
        <Text style={{color:'#aaa', marginTop:12}}>Telephone WhatsApp</Text>
        <TextInput style={s.input} placeholder="690123456" placeholderTextColor="#888" keyboardType="phone-pad" maxLength={12} value={tel} onChangeText={onChangeTel} />
        {msgTel!=='' && <Text style={{color: msgTel.includes('✅') ? '#00FF88' : '#ff4444', marginTop:4}}>{msgTel}</Text>}
        <Text style={{color:'#aaa', marginTop:12}}>Mot de passe (min 6)</Text>
        <TextInput style={s.input} placeholder="Au moins 6 caracteres" placeholderTextColor="#888" secureTextEntry value={mdpUser} onChangeText={onChangeMdp} />
        {msgMdp!=='' && <Text style={{color: msgMdp.includes('✅') ? '#00FF88' : '#ff4444', marginTop:4}}>{msgMdp}</Text>}
        <TouchableOpacity style={s.btnVert} onPress={inscrire}><Text style={s.txtBtn}>S'INSCRIRE / VALIDER</Text></TouchableOpacity>
        <Text style={s.disclaimer}>Les paris sportifs ne sont pas 100% surs. Jouez avec moderation.</Text>
        <Modal visible={showGoogle} transparent animationType="slide">
          <View style={{flex:1, backgroundColor:'rgba(0,0,0,0.8)', justifyContent:'center', padding:20}}>
            <View style={{backgroundColor:'#fff', borderRadius:16, padding:20}}>
              <Text style={{fontSize:20, fontWeight:'bold', color:'#000', textAlign:'center'}}>Choisis un compte Google</Text>
              {COMPTES_GOOGLE.map(c=>(
                <TouchableOpacity key={c.email} onPress={()=>setGoogleChoisi(c)} style={[s.googleCompte, googleChoisi?.email===c.email && {borderColor:'#4285F4', borderWidth:2, backgroundColor:'#E8F0FE'}]}>
                  <View style={[s.googleAvatar, {backgroundColor:c.couleur}]}><Text style={{color:'#fff', fontWeight:'bold', fontSize:18}}>{c.lettre}</Text></View>
                  <View style={{flex:1}}><Text style={{color:'#000', fontWeight:'bold'}}>{c.nom}</Text><Text style={{color:'#666', fontSize:12}}>{c.email}</Text></View>
                  {googleChoisi?.email===c.email && <Text style={{color:'#4285F4', fontWeight:'bold'}}>✓</Text>}
                </TouchableOpacity>
              ))}
              <Text style={{color:'#000', marginTop:14, fontWeight:'bold'}}>Ou tape ton Gmail :</Text>
              <TextInput style={[s.input, {backgroundColor:'#eee', color:'#000'}]} placeholder="toncompte@gmail.com" placeholderTextColor="#888" autoCapitalize="none" value={emailGoogleManuel} onChangeText={setEmailGoogleManuel} />
              <TouchableOpacity style={s.btnGoogle2} onPress={validerGoogle}><Text style={{color:'#fff', fontWeight:'bold', textAlign:'center'}}>Continuer avec ce compte</Text></TouchableOpacity>
              <TouchableOpacity onPress={()=>{setShowGoogle(false); setGoogleChoisi(null);}} style={{marginTop:12}}><Text style={{color:'#888', textAlign:'center'}}>Annuler</Text></TouchableOpacity>
            </View>
          </View>
        </Modal>
      </ScrollView>
    );
  }
  const livePreds = matchLiveSel ? analyserLive(matchLiveSel) : [];
  const meilleurProno = livePreds.length ? [...livePreds].sort((a,b)=>b.pct-a.pct)[0] : null;
  const forfaitChoisiAffiche = planChoisi ? PRIX_VIP.find(p=>p.titre===planChoisi) : null;
  return (
    <View style={{flex:1, backgroundColor:'#000'}}>
      <View style={s.header}>
        <Image source={Logo} style={{width:180, height:65, alignSelf:'center', resizeMode:'contain'}} />
        <Text style={s.sub}>Bonjour {user?.nom} - {adminConnecte ? '👑 ADMIN - Cle '+cleActive : estVipClient ? '👑 VIP - '+calculerResteVip() : 'GRATUIT'} - {apiStatus}</Text>
      </View>
      <ScrollView style={{flex:1, padding:16}}>
        {page==='Accueil' && (
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:12}}>
              {jours.map(j=>(
                <TouchableOpacity key={j} onPress={()=>changerJour(j)} style={[s.jourBtn, jourSel===j && s.jourActif]}><Text style={{color: jourSel===j ? '#000':'#fff', fontWeight:'bold'}}>{j} Dec</Text><Text style={{color: jourSel===j ? '#000':'#aaa', fontSize:11}}>{j===18?'Auj.': j===19?'Demain':''}</Text></TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={{color:'#00FF88', fontSize:11, marginBottom:6}}>🤖 IA AUTO : Jour 5 min - Nuit 15 min - LIVE: {nbLive} - Req: {nbRequetes} / 100 - Cle active : {cleActive}</Text>
            {msgDebug!=='' && <Text style={{color:'#FFD700', fontSize:11, marginBottom:8}}>{msgDebug}</Text>}
            <View style={s.filtres}>
              <TouchableOpacity onPress={()=>changerFiltre('FOOT')} style={[s.btnFiltre, filtre==='FOOT' && s.actif]}><Text style={s.txtBtn}>⚽ FOOTBALL</Text></TouchableOpacity>
              <TouchableOpacity onPress={()=>changerFiltre('BASKET')} style={[s.btnFiltre, filtre==='BASKET' && s.actif]}><Text style={s.txtBtn}>🏀 BASKET</Text></TouchableOpacity>
            </View>
            {loading && <ActivityIndicator color="#00FF88" size="large" />}
            {matchsReels.length===0 && !loading && <View style={s.box}><Text style={{color:'#fff', fontWeight:'bold', textAlign:'center'}}>AUCUN MATCH - {msgDebug}</Text><Text style={{color:'#aaa', textAlign:'center', marginTop:8}}>Va dans Profil - Admin, colle ta cle, clique Tester</Text></View>}
            {matchsAffiches.map(carteMatch)}
            {totalFiltre > nbAffiches && <TouchableOpacity style={s.btnVert} onPress={()=>setNbAffiches(nbAffiches+30)}><Text style={s.txtBtn}>VOIR PLUS (+30) - 0 requete</Text></TouchableOpacity>}
          </View>
        )}
        {page==='Gratuit' && <View>{publies.filter(c=>c.type==='GRATUIT').length===0 ? <Text style={{color:'#aaa', textAlign:'center', marginTop:20}}>En attente - IA prepare 20x Double Chance par jour</Text> : publies.filter(c=>c.type==='GRATUIT').map(c=>(<View key={c.id}><View style={s.couponHead}><Text style={{color:'#fff', fontWeight:'bold'}}>{c.type} - 20 Events</Text></View>{c.events.map(e=>carteEventCoteACote(e,false))}</View>))}</View>}
        {page==='VIP' && (
          <View>
            {!estAdminVip ? (
              <View>
                <Text style={s.titre}>CHOISIS TON ABONNEMENT VIP</Text>
                {PRIX_VIP.map(p=>(
                  <TouchableOpacity key={p.id} onPress={()=>setPlanChoisi(p.titre)} style={[s.box, planChoisi===p.titre && {borderColor:'#00FF88', borderWidth:2}]}>
                    <Text style={{color:'#fff', fontWeight:'bold', fontSize:16}}>{p.titre} - {p.prix}</Text>
                    <Text style={{color:'#00FF88', marginTop:4}}>{p.duree} - {p.jours} jour(s) {planChoisi===p.titre ? '✓ CHOISI' : ''}</Text>
                  </TouchableOpacity>
                ))}
                {forfaitChoisiAffiche && <View style={{backgroundColor:'#FFD700', padding:12, borderRadius:10, marginTop:10}}><Text style={{color:'#000', fontWeight:'bold', textAlign:'center'}}>Tu as choisi : {forfaitChoisiAffiche.titre} - {forfaitChoisiAffiche.prix} = {forfaitChoisiAffiche.jours} jour(s)</Text></View>}
                <TouchableOpacity style={s.btnVert} onPress={()=>ouvrirPaiement(planChoisi ? PRIX_VIP.find(x=>x.titre===planChoisi) : null)}><Text style={s.txtBtn}>DEVENIR VIP - {planChoisi || 'CHOISIS UN PLAN'}</Text></TouchableOpacity>
                <View style={{backgroundColor:'#222', padding:12, borderRadius:10, marginTop:12, alignItems:'center'}}><Text style={{color:'#aaa', fontSize:11}}>Numero actuel de paiement :</Text><Text style={{color:'#FFD700', fontWeight:'bold', fontSize:16, marginTop:4}}>{numeroPaiementAdmin} - {nomPaiementAdmin}</Text></View>
              </View>
            ) : (
              <View>
                <View style={{backgroundColor:'#FFD700', padding:16, borderRadius:14, marginBottom:12}}>
                  <Text style={{color:'#000', fontWeight:'bold', textAlign:'center', fontSize:18}}>👑 Vous êtes VIP</Text>
                  <Text style={{color:'#000', fontWeight:'bold', textAlign:'center', fontSize:16, marginTop:4}}>{vipPlanActif || planChoisi} - {vipPrixActif ? vipPrixActif+' FCFA' : ''}</Text>
                  <Text style={{color:'#000', fontWeight:'bold', textAlign:'center', marginTop:4}}>⏳ {calculerResteVip()}</Text>
                  {vipExpireAt && <Text style={{color:'#000', textAlign:'center', fontSize:11, marginTop:2}}>Fin le {dateFinVipTexte()}</Text>}
                </View>
                {publies.filter(c=>c.type.includes('VIP')).length===0 ? (
                  <View style={{backgroundColor:'#1a1a1a', padding:20, borderRadius:14, alignItems:'center', marginTop:10}}>
                    <Text style={{fontSize:40}}>⏳</Text>
                    <Text style={{color:'#fff', fontWeight:'bold', textAlign:'center', marginTop:10, fontSize:16}}>Aucun coupon VIP pour le moment</Text>
                    <Text style={{color:'#aaa', textAlign:'center', marginTop:8}}>L IA prépare ton coupon SAFE{'\n'}6 Events - Cote = 3.02{'\n'}Reviens dans quelques minutes.</Text>
                  </View>
                ) : publies.filter(c=>c.type.includes('VIP')).map(c=>(
                  <View key={c.id}><View style={s.couponHeadVip}><Text style={{color:'#000', fontWeight:'bold', textAlign:'center', fontSize:16}}>Cote = {c.cote}</Text></View>{c.events.map(e=>carteEventCoteACote(e,true))}</View>
                ))}
              </View>
            )}
          </View>
        )}
        {page==='Valides' && (
          <View>
            <Text style={s.titre}>COUPONS VALIDES - IA AUTO</Text>
            {historiqueValides.length===0 && <Text style={{color:'#aaa', textAlign:'center', marginTop:20}}>Aucun coupon termine pour le moment.{'\n'}L IA envoie ici automatiquement apres la fin des matchs.</Text>}
            {historiqueValides.map(c=>(
              <View key={c.id}>
                <TouchableOpacity onPress={()=>setCouponOuvert(couponOuvert===c.id ? null : c.id)} style={[s.carte, {borderLeftWidth:4, borderLeftColor: c.resultat==='GAGNE' ? '#00FF88' : '#ff4444'}]}>
                  <View style={s.row}>
                    <Text style={{color:'#fff', fontWeight:'bold'}}>{c.categorie==='VIP' ? '👑 VIP - ' : '🎁 GRATUIT - '}{c.type}{c.categorie==='VIP' ? ' - Cote = '+c.cote : ''}</Text>
                    <Text style={{color: c.resultat==='GAGNE'?'#00FF88':'#ff4444', fontWeight:'bold'}}>{c.resultat}</Text>
                  </View>
                  <Text style={{color:'#aaa', fontSize:11, marginTop:4}}>{c.date} - {c.categorie==='VIP' ? 'Coupon VIP - 6 Events SAFE' : 'Pari Gratuit - 20x Double Chance'}</Text>
                </TouchableOpacity>
                {couponOuvert===c.id && c.events.map((e,i)=>(
                  <View key={i} style={[s.carte, {marginLeft:12}]}><Text style={{color:'#fff'}}>{e.m} - {e.heure || ''}</Text><Text style={{color:'#aaa', marginTop:2}}>{e.opt} - Cote {e.cote} - {e.res}</Text></View>
                ))}
              </View>
            ))}
          </View>
        )}
        {page==='Profil' && !adminConnecte && (
          <View>
            {carteProfil()}
            <Text style={s.titre}>ESPACE ADMIN</Text>
            <TextInput style={s.input} placeholder="Mot de passe Admin" placeholderTextColor="#888" secureTextEntry value={mdpAdminSaisi} onChangeText={setMdpAdminSaisi} />
            <TouchableOpacity style={s.btnAdmin} onPress={entrerAdmin}><Text style={s.txtBtn}>ENTRER EN TANT QU'ADMIN - VIP GRATUIT</Text></TouchableOpacity>
          </View>
        )}
        {page==='Profil' && adminConnecte && (
          <View>
            <View style={{backgroundColor:'#FFD700', padding:14, borderRadius:12}}><Text style={{color:'#000', fontWeight:'bold', textAlign:'center', fontSize:16}}>👑 ADMIN CONNECTE</Text><Text style={{color:'#000', textAlign:'center', fontSize:11, marginTop:2}}>Tu restes Admin jusqu a ce que TU cliques sur Se deconnecter en bas</Text></View>
            <Text style={s.titre}>DASHBOARD ADMIN - IA AUTO - OPTION A 1XBET</Text>
            <Text style={{color:'#aaa'}}>Req: {nbRequetes} / 100 - Cle active : {cleActive}</Text>
            <View style={{backgroundColor:'#1a1a1a', padding:16, borderRadius:14, borderWidth:2, borderColor:'#FFD700', marginTop:16}}>
              <Text style={{color:'#FFD700', fontWeight:'bold', fontSize:16}}>💰 NUMERO DE PAIEMENT - TU CHANGES TOI-MEME</Text>
              <Text style={{color:'#aaa', fontSize:11, marginTop:6}}>Numero actuel que les clients voient :</Text>
              <Text style={{color:'#00FF88', fontWeight:'bold', fontSize:18, marginTop:4}}>{numeroPaiementAdmin} - {nomPaiementAdmin}</Text>
              <Text style={{color:'#aaa', marginTop:12}}>Nouveau numero Orange Money :</Text>
              <TextInput style={s.input} placeholder="Ex: 692220285" placeholderTextColor="#888" keyboardType="phone-pad" maxLength={9} value={numeroPaiementEdit} onChangeText={setNumeroPaiementEdit} />
              <Text style={{color:'#aaa', marginTop:10}}>Nom du compte Orange Money :</Text>
              <TextInput style={s.input} placeholder="Ex: Moustapha Nsangou" placeholderTextColor="#888" value={nomPaiementEdit} onChangeText={setNomPaiementEdit} />
              <TouchableOpacity style={[s.btnVert, {backgroundColor:'#FFD700'}]} onPress={sauvegarderNumeroPaiement}><Text style={{color:'#000', fontWeight:'bold', textAlign:'center'}}>💾 SAUVEGARDER LE NUMERO DE PAIEMENT</Text></TouchableOpacity>
            </View>
            <Text style={s.titre}>🔑 TES 2 CLES API - COMMENT METTRE :</Text>
            <Text style={{color:'#aaa', fontSize:12}}>1. Colle ta Cle 1 en bas{'\n'}2. Colle ta Cle 2 en bas{'\n'}3. Clique Tester + Sauvegarder</Text>
            <View style={{backgroundColor:'#00FF88', padding:10, borderRadius:10, marginTop:10}}><Text style={{color:'#000', fontWeight:'bold', textAlign:'center'}}>✅ Cle active maintenant : Cle {cleActive}</Text></View>
            <Text style={{color:'#aaa', marginTop:16}}>Cle API 1 (principale) :</Text>
            <TextInput style={s.input} placeholder="Colle ta cle API 1 ici" placeholderTextColor="#888" value={cleApi} onChangeText={(v)=>{setCleApi(v); cleRef.current=v;}} />
            <Text style={{color: cleApi ? '#00FF88' : '#888', fontSize:11, marginTop:4}}>{cleApi ? '✅ Cle 1 mise : '+cleApi.slice(0,8)+'...' : '❌ Cle 1 vide'}</Text>
            <Text style={{color:'#aaa', marginTop:10}}>Cle API 2 (secours) :</Text>
            <TextInput style={s.input} placeholder="Colle ta cle API 2 ici" placeholderTextColor="#888" value={cleApi2} onChangeText={(v)=>{setCleApi2(v); cle2Ref.current=v;}} />
            <Text style={{color: cleApi2 ? '#00FF88' : '#888', fontSize:11, marginTop:4}}>{cleApi2 ? '✅ Cle 2 mise : '+cleApi2.slice(0,8)+'...' : '❌ Cle 2 vide'}</Text>
            <TouchableOpacity style={s.btnVert} onPress={testerAPI}><Text style={s.txtBtn}>{loading ? 'CONNEXION...' : 'Tester + Sauvegarder les 2 cles'}</Text></TouchableOpacity>
            <TouchableOpacity style={[s.btnVert, {backgroundColor:'#FFD700'}]} onPress={changerCleManuel}><Text style={{color:'#000', fontWeight:'bold', textAlign:'center'}}>🔄 CHANGER DE CLE MANUELLEMENT - Passer a Cle {cleActive===1 ? 2 : 1}</Text></TouchableOpacity>
            <Text style={{color:'#aaa', fontSize:11, marginTop:6, textAlign:'center'}}>Si Cle 1 finit, l app passe toute seule sur Cle 2. C est normal, ce n est pas un bug.</Text>
            <Text style={s.titre}>💰 DEMANDES DE PAIEMENT VIP - A VALIDER</Text>
            {demandesPaiement.length===0 ? <Text style={{color:'#aaa'}}>Aucune demande pour le moment</Text> : demandesPaiement.map(d=>{
              const forfaitD = getForfaitParPrix(d.prixNombre);
              return (
              <View key={d.id} style={s.box}>
                <Text style={{color:'#fff', fontWeight:'bold'}}>{d.client} - {forfaitD.titre} - {forfaitD.prix}</Text>
                <Text style={{color:'#00FF88', fontWeight:'bold', marginTop:4}}>⏳ Si tu valides : {forfaitD.titre} - {forfaitD.prix} = {forfaitD.jours} jour(s)</Text>
                <Text style={{color:'#aaa', marginTop:4}}>Numero qui a paye : {d.numeroClient} - Paye sur : {d.numeroPaye} - {d.date}</Text>
                <View style={{flexDirection:'row', gap:8, marginTop:10}}>
                  <TouchableOpacity onPress={()=>validerPaiementAdmin(d)} style={[s.btnVert, {flex:1}]}><Text style={s.txtBtn}>✅ J AI RECU - ACTIVER {forfaitD.jours} JOURS - {forfaitD.prix}</Text></TouchableOpacity>
                  <TouchableOpacity onPress={()=>setDemandesPaiement(demandesPaiement.filter(x=>x.id!==d.id))} style={[s.btnAdmin, {flex:1}]}><Text style={{color:'#fff', fontWeight:'bold', textAlign:'center'}}>❌ REFUSER</Text></TouchableOpacity>
                </View>
              </View>
              );
            })}
            <Text style={s.titre}>🤖 IA AUTO - OPTION A : 1XBET PUIS IA SAFE - VIP 6 + GRATUIT 20</Text>
            <TouchableOpacity style={s.btnVert} onPress={genererIA}><Text style={s.txtBtn}>GENERER AVEC IA - VIP 6 + GRATUIT 20</Text></TouchableOpacity>
            <TouchableOpacity style={[s.btnVert, {backgroundColor:'#FFD700'}]} onPress={verifierEtPublierResultatsAuto}><Text style={{color:'#000', fontWeight:'bold', textAlign:'center'}}>🤖 IA : VERIFIER LES RESULTATS MAINTENANT</Text></TouchableOpacity>
            {enAttente.map(c=>(
              <View key={c.id}>
                <View style={[s.couponHead, c.type.includes('VIP') && {backgroundColor:'#FFD700'}]}><Text style={{color: c.type.includes('VIP') ? '#000' : '#fff', fontWeight:'bold', textAlign:'center'}}>{c.type.includes('VIP') ? 'Cote = '+c.cote+' - 6 Events SAFE' : c.type+' - 20 Events'}</Text></View>
                {c.events.slice(0,6).map(e=>carteEventCoteACote(e, c.type.includes('VIP')))}
                {c.events.length>6 && <Text style={{color:'#aaa', textAlign:'center', marginBottom:10}}>... + {c.events.length-6} autres events - Voir tout apres publication</Text>}
                <View style={{flexDirection:'row', gap:8, marginBottom:16}}>
                  <TouchableOpacity onPress={()=>validerCoupon(c)} style={[s.btnVert, {flex:1}]}><Text style={s.txtBtn}>PUBLIER</Text></TouchableOpacity>
                  <TouchableOpacity onPress={()=>setEnAttente(enAttente.filter(x=>x.id!==c.id))} style={[s.btnAdmin, {flex:1}]}><Text style={{color:'#fff', fontWeight:'bold', textAlign:'center'}}>REFUSER</Text></TouchableOpacity>
                </View>
              </View>
            ))}
            <Text style={s.titre}>📋 COUPONS PUBLIES - IA GERE LES RESULTATS</Text>
            {publies.length===0 ? <Text style={{color:'#aaa'}}>Aucun coupon publie - L IA attend la fin des matchs pour envoyer dans Validés</Text> : publies.map(c=>(
              <View key={c.id} style={s.box}>
                <Text style={{color:'#fff', fontWeight:'bold'}}>{c.categorie==='VIP' ? '👑 VIP - ' : '🎁 GRATUIT - '}{c.type}{c.categorie==='VIP' ? ' - Cote = '+c.cote : ''} - {c.events.filter(e=>e.res==='GAGNE').length}/{c.events.length} deja GAGNE</Text>
              </View>
            ))}
            <TouchableOpacity style={[s.btnAdmin, {marginTop:20, padding:16}]} onPress={()=>{setAdminConnecte(false); setMdpAdminSaisi(''); Alert.alert('Admin deconnecte ✅', 'Tu as deconnecte toi-meme. Pour revenir Admin, remets ton mot de passe.');}}><Text style={{color:'#fff', fontWeight:'bold', textAlign:'center', fontSize:16}}>🚪 SE DECONNECTER ADMIN - C EST TOI QUI CLIQUES ICI</Text></TouchableOpacity>
          </View>
        )}
        <Text style={s.disclaimer}>Les paris sportifs ne sont pas 100% surs. Jouez avec moderation.</Text>
      </ScrollView>
      <View style={s.bottomNav}>
        {tabBtn('Accueil','🏠','Accueil')}
        {tabBtn('Gratuit','🎁','Gratuit')}
        {tabBtn('VIP','👑','VIP')}
        {tabBtn('Valides','🎟️','Validés')}
        {tabBtn('Profil','👤','Profil')}
      </View>
      <Modal visible={showPaiement} transparent animationType="slide">
        <View style={{flex:1, backgroundColor:'rgba(0,0,0,0.85)', justifyContent:'center', padding:20}}>
          <View style={{backgroundColor:'#1a1a1a', borderRadius:20, padding:24, borderWidth:2, borderColor:'#FFD700'}}>
            <Text style={{color:'#FFD700', fontSize:20, fontWeight:'bold', textAlign:'center'}}>💰 PAIEMENT VIP</Text>
            <Text style={{color:'#fff', textAlign:'center', marginTop:10, fontWeight:'bold'}}>{planEnAttentePaiement ? planEnAttentePaiement.titre+' - '+planEnAttentePaiement.prix+' = '+planEnAttentePaiement.jours+' jour(s)' : ''}</Text>
            <Text style={{color:'#aaa', textAlign:'center', marginTop:8}}>1. Envoie l argent sur ce numero :</Text>
            <View style={{backgroundColor:'#FFD700', padding:16, borderRadius:14, marginTop:12, alignItems:'center'}}>
              <Text style={{color:'#000', fontSize:11, fontWeight:'bold'}}>PAYER CE NUMERO :</Text>
              <Text style={{color:'#000', fontSize:30, fontWeight:'bold', marginTop:4}}>{numeroPaiementAdmin}</Text>
              <Text style={{color:'#000', fontWeight:'bold', marginTop:4}}>{nomPaiementAdmin}</Text>
              <Text style={{color:'#000', fontSize:11, marginTop:2}}>Orange Money uniquement</Text>
            </View>
            <TouchableOpacity style={{backgroundColor:'#222', padding:10, borderRadius:8, marginTop:10, alignItems:'center'}} onPress={()=>{ Clipboard.setString(numeroPaiementAdmin); Alert.alert('Copie ✅', 'Numero copie : '+numeroPaiementAdmin); }}><Text style={{color:'#fff', fontWeight:'bold'}}>📋 COPIER LE NUMERO : {numeroPaiementAdmin}</Text></TouchableOpacity>
            <Text style={{color:'#aaa', textAlign:'center', marginTop:12}}>2. Mets le numero avec lequel tu as paye :</Text>
            <TextInput style={s.input} placeholder="Ton numero Orange Money, ex: 690123456" placeholderTextColor="#888" keyboardType="phone-pad" value={numeroClientPaiement} onChangeText={setNumeroClientPaiement} />
            <TouchableOpacity style={[s.btnVert, {backgroundColor:'#FFD700'}]} onPress={confirmerJaiPaye}><Text style={{color:'#000', fontWeight:'bold', textAlign:'center'}}>✅ J AI PAYE SUR {numeroPaiementAdmin} - ENVOYER</Text></TouchableOpacity>
            <TouchableOpacity onPress={()=>setShowPaiement(false)} style={{marginTop:12}}><Text style={{color:'#888', textAlign:'center'}}>Fermer</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={showCadenas} transparent animationType="slide">
        <View style={{flex:1, backgroundColor:'rgba(0,0,0,0.85)', justifyContent:'center', padding:20}}>
          <View style={{backgroundColor:'#1a1a1a', borderRadius:20, padding:24, alignItems:'center', borderWidth:2, borderColor:'#FFD700'}}>
            <Text style={{fontSize:70}}>🔒</Text>
            <Text style={{color:'#fff', fontSize:22, fontWeight:'bold', textAlign:'center', marginTop:12}}>RESERVE AUX VIP</Text>
            <Text style={{color:'#FFD700', fontWeight:'bold', textAlign:'center', marginTop:8}}>{matchLiveSel ? matchLiveSel.e1+' vs '+matchLiveSel.e2 : ''}</Text>
            <TouchableOpacity style={[s.btnVert, {width:'100%', backgroundColor:'#FFD700'}]} onPress={()=>{setShowCadenas(false); setPage('VIP');}}><Text style={{color:'#000', fontWeight:'bold', textAlign:'center'}}>👑 DEVENIR VIP</Text></TouchableOpacity>
            <TouchableOpacity onPress={()=>setShowCadenas(false)} style={{marginTop:14}}><Text style={{color:'#888', textAlign:'center'}}>Fermer</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={showLiveIA} transparent animationType="slide">
        <View style={{flex:1, backgroundColor:'rgba(0,0,0,0.9)', justifyContent:'center', padding:16}}>
          <View style={{backgroundColor:'#151515', borderRadius:16, padding:16, maxHeight:'90%'}}>
            <ScrollView>
              <Text style={{color:'#FFD700', fontWeight:'bold', textAlign:'center', fontSize:16}}>👑 IA LIVE VIP</Text>
              {matchLiveSel && (
                <View>
                  <Text style={{color:'#fff', fontWeight:'bold', textAlign:'center', marginTop:10}}>{matchLiveSel.e1} vs {matchLiveSel.e2}</Text>
                  <Text style={{color:'#00FF88', fontWeight:'bold', textAlign:'center', fontSize:22, marginTop:8}}>Score : {matchLiveSel.score || '0 - 0'}</Text>
                  {meilleurProno && <View style={{backgroundColor:'#00FF88', padding:12, borderRadius:10, marginTop:12}}><Text style={{color:'#000', fontWeight:'bold', textAlign:'center'}}>⭐ {meilleurProno.titre}</Text></View>}
                  {livePreds.map((p,i)=>(
                    <View key={i} style={s.livePredCase}>
                      <View style={{flexDirection:'row', justifyContent:'space-between'}}><Text style={{color:'#fff', fontWeight:'bold', flex:1}}>{p.icon} {p.titre}</Text><Text style={{color:'#00FF88', fontWeight:'bold'}}>Cote {p.cote}</Text></View>
                    </View>
                  ))}
                </View>
              )}
              <TouchableOpacity onPress={()=>setShowLiveIA(false)} style={[s.btnVert, {marginTop:12}]}><Text style={s.txtBtn}>FERMER</Text></TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
const s = StyleSheet.create({
  container:{flex:1, backgroundColor:'#000'},
  header:{padding:12, paddingTop:20, backgroundColor:'#000', alignItems:'center'},
  sub:{color:'#aaa', fontSize:11, marginBottom:10, textAlign:'center'},
  filtres:{flexDirection:'row', gap:10, marginBottom:12},
  btnFiltre:{flex:1, padding:12, backgroundColor:'#222', borderRadius:10, alignItems:'center'},
  actif:{backgroundColor:'#00FF88'},
  txtBtn:{color:'#000', fontWeight:'bold', textAlign:'center'},
  carte:{backgroundColor:'#1a1a1a', padding:16, borderRadius:12, marginBottom:12},
  carteMatch:{backgroundColor:'#151515', padding:14, borderRadius:16, marginBottom:12, borderWidth:1, borderColor:'#222'},
  ligueRow:{flexDirection:'row', alignItems:'center', gap:6, marginBottom:12},
  ligueTxt:{color:'#aaa', fontSize:11, flex:1},
  badge:{paddingHorizontal:8, paddingVertical:4, borderRadius:12},
  badgeTxt:{color:'#000', fontSize:11, fontWeight:'bold'},
  teamsRow:{flexDirection:'row', alignItems:'center'},
  teamBox:{flex:1, alignItems:'center'},
  teamLogo:{width:44, height:44, resizeMode:'contain', backgroundColor:'#fff', borderRadius:22},
  teamLogoPetit:{width:36, height:36, resizeMode:'contain', backgroundColor:'#fff', borderRadius:18},
  teamLogoGrand:{width:58, height:58, resizeMode:'contain', backgroundColor:'#fff', borderRadius:29},
  lettre:{width:44, height:44, borderRadius:22, backgroundColor:'#00FF88', textAlign:'center', lineHeight:44, fontSize:20, fontWeight:'bold'},
  lettrePetit:{width:36, height:36, borderRadius:18, backgroundColor:'#00FF88', textAlign:'center', lineHeight:36, fontSize:16, fontWeight:'bold'},
  lettreGrand:{width:58, height:58, borderRadius:29, backgroundColor:'#FFD700', textAlign:'center', lineHeight:58, fontSize:24, fontWeight:'bold'},
  teamName:{color:'#fff', fontSize:12, fontWeight:'bold', textAlign:'center', marginTop:6},
  teamNamePetit:{color:'#fff', fontSize:11, fontWeight:'bold', textAlign:'center', marginTop:4},
  scoreBox:{alignItems:'center', paddingHorizontal:8},
  vsTxt:{color:'#888', fontSize:14, fontWeight:'bold'},
  heureTxt:{color:'#aaa', fontSize:10, marginTop:4},
  confianceTxt:{fontWeight:'bold', fontSize:12, marginTop:2},
  row:{flexDirection:'row', justifyContent:'space-between', alignItems:'center'},
  profilCard:{alignItems:'center', padding:20},
  avatar:{width:70, height:70, borderRadius:35, backgroundColor:'#00FF88', textAlign:'center', lineHeight:70, fontSize:30, fontWeight:'bold'},
  nom:{color:'#fff', fontSize:20, fontWeight:'bold', marginTop:10},
  statutVip:{color:'#00FF88'},
  btnVert:{backgroundColor:'#00FF88', padding:14, borderRadius:10, marginTop:12, alignItems:'center'},
  btnAdmin:{backgroundColor:'#ff4444', padding:14, borderRadius:10, marginTop:12, alignItems:'center'},
  btnGoogle:{backgroundColor:'#fff', padding:14, borderRadius:10, marginTop:20, alignItems:'center'},
  txtGoogle:{color:'#000', fontWeight:'bold', fontSize:15},
  btnGoogle2:{backgroundColor:'#4285F4', padding:14, borderRadius:10, marginTop:16},
  titre:{color:'#fff', fontSize:18, fontWeight:'bold', marginTop:20, marginBottom:10},
  input:{backgroundColor:'#222', color:'#fff', padding:12, borderRadius:10, marginTop:6},
  box:{backgroundColor:'#1a1a1a', padding:16, borderRadius:12, marginBottom:14},
  jourBtn:{backgroundColor:'#222', paddingVertical:10, paddingHorizontal:16, borderRadius:10, marginRight:8, alignItems:'center'},
  jourActif:{backgroundColor:'#00FF88'},
  disclaimer:{color:'#888', fontSize:11, textAlign:'center', marginTop:20, marginBottom:20, paddingHorizontal:10},
  bottomNav:{flexDirection:'row', backgroundColor:'#111', borderTopWidth:1, borderTopColor:'#333', paddingVertical:10, paddingBottom:14},
  tabBtn:{flex:1, alignItems:'center'},
  tabActif:{borderTopWidth:2, borderTopColor:'#00FF88'},
  tabTxt:{color:'#888', fontSize:11, fontWeight:'bold', marginTop:2},
  googleCompte:{flexDirection:'row', alignItems:'center', gap:10, padding:12, borderRadius:12, borderWidth:1, borderColor:'#ddd', marginTop:10},
  googleAvatar:{width:40, height:40, borderRadius:20, alignItems:'center', justifyContent:'center'},
  eventCase:{backgroundColor:'#1a1a1a', padding:14, borderRadius:14, marginBottom:10, borderWidth:1, borderColor:'#222'},
  eventCaseVip:{backgroundColor:'#1a1a1a', padding:14, borderRadius:16, marginBottom:12, borderWidth:1, borderColor:'#333'},
  pronoRow:{flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginTop:8, backgroundColor:'#222', padding:10, borderRadius:8},
  pronoRowPetit:{flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginTop:6, backgroundColor:'#222', padding:8, borderRadius:8},
  optRow:{flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginTop:10},
  optTxt:{color:'#fff', fontWeight:'bold', fontSize:13, flex:1},
  coteTxt:{color:'#00FF88', fontWeight:'bold', fontSize:16},
  barreFond:{height:6, backgroundColor:'#333', borderRadius:3, marginTop:8, overflow:'hidden'},
  barreRempli:{height:6, borderRadius:3},
  couponHead:{backgroundColor:'#222', padding:12, borderRadius:10, marginBottom:10},
  couponHeadVip:{backgroundColor:'#FFD700', padding:12, borderRadius:10, marginBottom:10},
  carteLive:{backgroundColor:'#3A3A3A', paddingVertical:16, paddingHorizontal:10, borderRadius:12, marginBottom:12, borderBottomWidth:1, borderBottomColor:'#222'},
  liveRow:{flexDirection:'row', alignItems:'center', justifyContent:'space-between'},
  liveNomGauche:{color:'#fff', fontSize:13, fontWeight:'600', flex:1, textAlign:'center', marginRight:4},
  liveNomDroite:{color:'#fff', fontSize:13, fontWeight:'600', flex:1, textAlign:'center', marginLeft:4},
  liveLogo:{width:40, height:40, borderRadius:20, backgroundColor:'#fff', resizeMode:'contain'},
  lettreLive:{width:40, height:40, borderRadius:20, backgroundColor:'#fff', textAlign:'center', lineHeight:40, fontSize:16, fontWeight:'bold', color:'#000'},
  liveScoreBox:{alignItems:'center', paddingHorizontal:10, minWidth:70},
  liveScore:{color:'#fff', fontSize:24, fontWeight:'bold'},
  liveMinute:{color:'#fff', fontSize:16, marginTop:2},
  liveBas:{flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginTop:14, paddingTop:12, borderTopWidth:1, borderTopColor:'#222'},
  liveLigue:{color:'#aaa', fontSize:12},
  btnLive:{backgroundColor:'#FF0000', paddingHorizontal:22, paddingVertical:7, borderRadius:6},
  txtLive:{color:'#fff', fontWeight:'bold', fontSize:14},
  catRow:{flexDirection:'row', alignItems:'center', gap:6, marginBottom:10, backgroundColor:'#222', padding:8, borderRadius:8},
  catTxt:{color:'#FFD700', fontSize:11, fontWeight:'bold', flex:1},
  livePredCase:{backgroundColor:'#222', padding:12, borderRadius:12, marginTop:10},
});