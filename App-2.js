import 'react-native-url-polyfill/auto';
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, ActivityIndicator,
  RefreshControl, StyleSheet, Alert, Image, TextInput,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { createClient } from '@supabase/supabase-js';

WebBrowser.maybeCompleteAuthSession();

const SUPABASE_URL = 'https://xabsmylbspgfqrshbnss.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-_Om8jtb3DKNkxlA0UGQXg_VyboWRSu';
const REDIRECT = 'ziadepronos://auth';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Numéro de paiement provisoire (à remplir), en attendant NotchPay
const NUMERO_PAIEMENT = '+237 692 22 02 85';

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre'];

const dateDuJour = () => {
  const d = new Date();
  return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
};
const frDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MOIS[m - 1]} ${y}`;
};
const aujourdhui = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const heure = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function badge(result) {
  if (result === 'won') return { t: 'Gagné', c: '#22c55e' };
  if (result === 'lost') return { t: 'Perdu', c: '#ef4444' };
  return { t: 'En attente', c: '#f59e0b' };
}

function selLabel(p) {
  const names = { Home: p.home_team, Away: p.away_team, Draw: 'Nul' };
  const parts = (p.selection || '').split('/');
  if (p.market === 'Double Chance') {
    return 'Double chance : ' + parts.map((x) => names[x] || x).join(' ou ');
  }
  if (p.market === 'Goals Over/Under') {
    const [side, line] = p.selection.split(' ');
    return `${side === 'Over' ? 'Plus' : 'Moins'} de ${line} buts`;
  }
  if (parts[0] === 'Draw') return 'Match nul';
  return 'Victoire ' + (names[parts[0]] || parts[0]);
}

async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: REDIRECT, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const res = await WebBrowser.openAuthSessionAsync(data.url, REDIRECT);
  if (res.type !== 'success' || !res.url) return;
  const part = res.url.includes('#') ? res.url.split('#')[1] : (res.url.split('?')[1] || '');
  const params = new URLSearchParams(part);
  const err = params.get('error_description');
  if (err) throw new Error(err);
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  if (access_token && refresh_token) {
    const { error: e2 } = await supabase.auth.setSession({ access_token, refresh_token });
    if (e2) throw e2;
  }
}

function Login() {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    try {
      setBusy(true);
      await signInWithGoogle();
    } catch (e) {
      Alert.alert('Connexion impossible', String(e.message || e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={s.loginWrap}>
      <Text style={s.logo}>ZIADE PRONOS</Text>
      <Text style={s.loginSub}>Pronostics football</Text>
      <TouchableOpacity style={s.googleBtn} onPress={go} disabled={busy}>
        {busy ? <ActivityIndicator color="#111" /> : <Text style={s.googleTxt}>Continuer avec Google</Text>}
      </TouchableOpacity>
      <Text style={s.warn}>
        Les paris ne sont pas sûrs à 100 %. Jouez avec modération. Réservé aux personnes de 18 ans et plus.
      </Text>
    </View>
  );
}

function Match({ m, fallback }) {
  const x = m || fallback;
  return (
    <View>
      <Text style={s.league}>{x.country ? x.country + ' · ' : ''}{x.league} · {heure(x.kickoff)}</Text>
      {['home', 'away'].map((k) => (
        <View key={k} style={s.teamRow}>
          {x[k + '_logo'] ? <Image source={{ uri: x[k + '_logo'] }} style={s.crest} /> : null}
          <Text style={[s.teams, { flex: 1 }]}>{x[k + '_team']}</Text>
          <Text style={s.odds}>{x['score_' + k] ?? ''}</Text>
        </View>
      ))}
    </View>
  );
}

function PickCard({ p, m }) {
  const b = badge(p.result);
  return (
    <View style={s.card}>
      <Match m={m} fallback={p} />
      <View style={s.row}>
        <Text style={s.sel}>{selLabel(p)}</Text>
        <Text style={s.odds}>{Number(p.odds).toFixed(2)}</Text>
      </View>
      {p.analysis ? <Text style={s.analysis}>{p.analysis}</Text> : null}
      <Text style={[s.badge, { color: b.c, borderColor: b.c }]}>{b.t}</Text>
    </View>
  );
}

function Empty({ text }) {
  return <Text style={s.empty}>{text}</Text>;
}

const TABS = [
  { k: 'home', t: 'Accueil', i: '🏠' },
  { k: 'free', t: 'Gratuit', i: '⚽' },
  { k: 'vip', t: 'VIP', i: '👑' },
  { k: 'coupons', t: 'Coupons', i: '✅' },
  { k: 'account', t: 'Compte', i: '👤' },
];

function Splash() {
  return (
    <View style={[s.loginWrap, { alignItems: 'center' }]}>
      <Image source={require('./icon.png')} style={{ width: 180, height: 180, borderRadius: 36 }} />
      <Text style={s.warn}>Les paris sportifs ne sont pas sûrs à 100 %. Misez de manière responsable.</Text>
    </View>
  );
}

const PLANS = [
  { k: 'jour', t: 'Jour', p: '500', f: 'jour · 500 F', l: ['Coupon du jour', 'Cote du jour'] },
  { k: 'semaine', t: 'Semaine', p: '2000', f: 'semaine · 2 000 F', l: ['7 jours d’accès', '+1 jour sans coupon'] },
  { k: 'mois', t: 'Mois', p: '5000', f: 'mois · 5 000 F', l: ['30 jours d’accès', '+1 jour sans coupon'] },
];

function Paiement({ uid, pay, dispo, attentePass, reload, cote }) {
  const [formule, setFormule] = useState('semaine');
  const [numero, setNumero] = useState('');
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const d = pay.find((x) => x.user_id === uid);
  const bloque = formule === 'jour' && !dispo;
  const send = async () => {
    if (!numero.trim() || !ref.trim()) return Alert.alert('Paiement', 'Indiquez le numéro et la référence.');
    setBusy(true);
    const { data, error } = await supabase.rpc('signaler_paiement', { p_numero: numero, p_reference: ref, p_formule: formule });
    setBusy(false);
    Alert.alert('Paiement', error ? (error.code === '23505' ? 'Cette référence ou une demande en attente existe déjà.' : error.message) : data);
    reload();
  };
  return (
    <View>
      <View style={v.hero}>
        <Text style={v.crown}>👑</Text>
        <Text style={v.heroTxt}>Réservé aux{'\n'}membres VIP</Text>
        <View style={v.pill}>
          <Text style={v.blanc}>⚽ Cote VIP du jour : </Text>
          <Text style={v.cote}>{cote || '—'}</Text>
        </View>
        <Text style={v.gris}>{cote ? 'Accès exclusif • Pronostics premium' : 'Pas encore de coupon VIP aujourd’hui'}</Text>
      </View>
      <Text style={v.titre}>Choisissez votre abonnement</Text>
      <View style={v.plans}>
        {PLANS.map((x) => {
          const on = formule === x.k;
          return (
            <TouchableOpacity key={x.k} style={[v.plan, on && v.planOn]} onPress={() => setFormule(x.k)}>
              <Text style={v.blanc}>{x.t}</Text>
              <Text style={[v.prix, on && { color: OR }]}>{x.p}</Text>
              <Text style={v.gris}>FCFA</Text>
              {x.l.map((l) => <Text key={l} style={v.ligne}>✓ {l}</Text>)}
              <Text style={[v.choisir, on && v.choisirOn]}>{on ? 'Choisi' : 'Choisir'}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {attentePass ? <View style={v.form}><Text style={v.blanc}>✅ Paiement validé : votre pass s’activera au prochain coupon VIP.</Text></View>
        : d && d.statut === 'attente' ? <View style={v.form}><Text style={v.blanc}>⏳ Paiement en cours de vérification.</Text></View>
        : (
          <View style={v.form}>
            <Text style={s.teams}>🧾 J’ai payé</Text>
            {d && d.statut === 'refuse' ? <Text style={s.error}>Votre dernière demande a été refusée.</Text> : null}
            <Text style={v.gris}>Payez au {NUMERO_PAIEMENT} (Orange Money), puis confirmez.</Text>
            <Text style={v.champ}>🎟️ 1 {PLANS.find((x) => x.k === formule).f}</Text>
            {bloque ? <Text style={s.error}>Pas de pass jour disponible maintenant : ne payez pas 500 F.</Text> : null}
            <TextInput style={v.champ} placeholder="📞 Numéro qui a payé" placeholderTextColor="#8b8578" value={numero} onChangeText={setNumero} keyboardType="phone-pad" />
            <TextInput style={v.champ} placeholder="📄 Référence reçue par SMS" placeholderTextColor="#8b8578" value={ref} onChangeText={setRef} autoCapitalize="characters" />
            <TouchableOpacity style={[v.valider, bloque && { opacity: 0.4 }]} onPress={send} disabled={busy || bloque}>
              <Text style={v.validerTxt}>J’ai payé - Valider ✓</Text>
            </TouchableOpacity>
          </View>
        )}
      <Text style={v.gris}>Activation après vérification de votre paiement. Aucun gain n’est garanti.</Text>
    </View>
  );
}

function Demandes({ pay, reload }) {
  const liste = pay.filter((x) => x.statut === 'attente');
  const traiter = (id, ok) => Alert.alert(ok ? 'Argent bien reçu sur votre compte ?' : 'Refuser cette demande ?', '', [
    { text: 'Annuler' },
    { text: 'Oui', onPress: async () => {
      const { data, error } = await supabase.rpc('traiter_paiement', { p_id: id, p_valider: ok });
      Alert.alert('Admin', error ? error.message : data);
      reload();
    } },
  ]);
  return (
    <View>
      <Text style={[s.teams, { marginBottom: 8 }]}>💰 Paiements à vérifier ({liste.length})</Text>
      {liste.map((x) => (
        <View key={x.id} style={s.card}>
          <Text style={s.teams}>{x.email}</Text>
          <Text style={s.sel}>{x.formule} · {x.numero}</Text>
          <Text style={s.analysis}>Réf. {x.reference} · {frDate(x.cree_le.slice(0, 10))}</Text>
          <TouchableOpacity style={[s.googleBtn, { marginVertical: 8 }]} onPress={() => traiter(x.id, true)}><Text style={s.googleTxt}>✅ Valider</Text></TouchableOpacity>
          <TouchableOpacity style={s.outBtn} onPress={() => traiter(x.id, false)}><Text style={s.outTxt}>❌ Refuser</Text></TouchableOpacity>
        </View>
      ))}
    </View>
  );
}

function Admin() {
  const [email, setEmail] = useState('');
  const give = async (days) => {
    const { data, error } = await supabase.rpc('admin_vip', { client_email: email.trim(), jours: days });
    Alert.alert('Admin', error ? error.message : data);
  };
  return (
    <View style={s.card}>
      <Text style={s.teams}>🛠️ Partie admin</Text>
      <TextInput style={s.input} placeholder="Gmail du client" placeholderTextColor="#6b7280"
        value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      {[[1, '1 jour · 500 F'], [7, '7 jours · 2 000 F'], [30, '30 jours · 5 000 F']].map(([j, t]) => (
        <TouchableOpacity key={j} style={[s.googleBtn, { marginBottom: 8 }]} onPress={() => give(j)}>
          <Text style={s.googleTxt}>Activer VIP {t}</Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity style={s.outBtn} onPress={() => give(0)}><Text style={s.outTxt}>Retirer le VIP</Text></TouchableOpacity>
    </View>
  );
}

function Main({ session }) {
  const uid = session.user.id;
  const [tab, setTab] = useState('home');
  const [picks, setPicks] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [isVip, setIsVip] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [open, setOpen] = useState(null);
  const [pay, setPay] = useState([]);
  const [dispo, setDispo] = useState(false);
  const [offerts, setOfferts] = useState(0);
  const [attentePass, setAttentePass] = useState(false);
  const [today, setToday] = useState([]);
  const [info, setInfo] = useState({});
  const [count, setCount] = useState(50);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      const [p, c, pr] = await Promise.all([
        supabase.from('picks').select('*')
          .order('pick_date', { ascending: false })
          .order('kickoff', { ascending: true }),
        supabase.from('coupons').select('*').order('coupon_date', { ascending: false }),
        supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      ]);
      if (p.error) throw p.error;
      if (c.error) throw c.error;
      setPicks(p.data || []);
      const now = new Date();
      const iso = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      const ids = [...new Set((p.data || []).map((x) => x.fixture_id))];
      const [t, f] = await Promise.all([
        supabase.from('matches').select('*').eq('match_date', iso).order('kickoff').limit(1000),
        supabase.from('matches').select('*').in('fixture_id', ids),
      ]);
      if (t.error) throw t.error;
      setToday(t.data || []);
      setInfo(Object.fromEntries((f.data || []).map((x) => [x.fixture_id, x])));
      setCoupons(c.data || []);
      const v = pr.data && pr.data.vip_until;
      setIsVip(!!v && new Date(v) > new Date());
      setIsAdmin(!!(pr.data && pr.data.is_admin));
      setOfferts((pr.data && pr.data.jours_offerts) || 0);
      setAttentePass(!!(pr.data && pr.data.pass_jour > 0));
      const [pa, di] = await Promise.all([
        supabase.from('paiements').select('*').order('id', { ascending: false }).limit(200),
        supabase.rpc('jour_disponible'),
      ]);
      setPay(pa.data || []);
      setDispo(di.data === true);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [uid]);

  useEffect(() => { load(); }, [load]);
  const refresh = () => { setRefreshing(true); load(); };

  const latest = picks.length ? picks[0].pick_date : null;
  const day = picks.filter((x) => x.pick_date === latest);
  const free = day.filter((x) => x.tier === 'free');
  const vip = day.filter((x) => x.tier === 'vip');

  const stats = (d, tier) => {
    const l = picks.filter((x) => x.pick_date === d && x.tier === tier);
    return {
      w: l.filter((x) => x.result === 'won').length,
      l: l.filter((x) => x.result === 'lost').length,
    };
  };

  const vipDone = coupons.filter((c) => c.tier === 'vip' && c.result !== 'pending');
  const vipWon = vipDone.filter((c) => c.result === 'won').length;

  const vipToday = coupons.find((x) => x.tier === 'vip' && x.coupon_date === latest);

  let title = '';
  let body = null;

  if (tab === 'home') {
    title = 'Accueil';
    body = today.length ? (
      <>
        {today.slice(0, count).map((m) => <View key={m.fixture_id} style={s.card}><Match m={m} /></View>)}
        {count < today.length ? (
          <TouchableOpacity style={s.googleBtn} onPress={() => setCount(count + 50)}>
            <Text style={s.googleTxt}>Voir plus ({today.length - count})</Text>
          </TouchableOpacity>
        ) : null}
      </>
    ) : <Empty text="Aucun match pour aujourd'hui. Tire vers le bas pour actualiser." />;
  } else if (tab === 'free') {
    title = 'Paris gratuit';
    body = free.length ? free.map((p) => <PickCard key={p.id} p={p} m={info[p.fixture_id]} />)
      : <Empty text="Pas encore de pronostics gratuits aujourd'hui." />;
  } else if (tab === 'vip') {
    title = 'VIP';
    if (!isVip) {
      body = (
        <Paiement uid={uid} pay={pay} dispo={dispo} attentePass={attentePass} reload={load}
          cote={vipToday && vipToday.total_odds && latest === aujourdhui() ? Number(vipToday.total_odds).toFixed(2) : null} />
      );
    } else if (!vip.length) {
      body = <Empty text="Pas de coupon VIP aujourd'hui : nous préférons ne rien proposer plutôt que de forcer un pari risqué." />;
    } else {
      const c = coupons.find((x) => x.tier === 'vip' && x.coupon_date === latest);
      const total = c && c.total_odds
        ? Number(c.total_odds).toFixed(2)
        : vip.reduce((a, x) => a * Number(x.odds), 1).toFixed(2);
      body = (
        <>
          <View style={s.card}>
            <Text style={s.league}>Cote totale du jour</Text>
            <Text style={s.total}>{total}</Text>
          </View>
          {vip.map((p) => <PickCard key={p.id} p={p} m={info[p.fixture_id]} />)}
        </>
      );
    }
  } else if (tab === 'coupons') {
    title = 'Coupon validé';
    body = (
      <>
        <Text style={s.note}>
          Résultats des 7 derniers jours. Taux VIP : {vipWon} coupon(s) gagné(s) sur {vipDone.length} terminé(s).
        </Text>
        {coupons.length ? coupons.map((c) => {
          const isV = c.tier === 'vip';
          const b = badge(c.result);
          const st = stats(c.coupon_date, 'free');
          return (
            <View key={c.id}>
            <TouchableOpacity style={s.card} onPress={() => setOpen(open === c.id ? null : c.id)}>
              <Text style={s.league}>{frDate(c.coupon_date)} · {isV ? 'VIP' : 'Gratuit'} · {open === c.id ? 'masquer ▲' : 'voir les matchs ▼'}</Text>
              {isV ? (
                <>
                  <Text style={s.teams}>Cote totale : {c.total_odds ? Number(c.total_odds).toFixed(2) : '-'}</Text>
                  <Text style={[s.badge, { color: b.c, borderColor: b.c }]}>{b.t}</Text>
                </>
              ) : (
                <Text style={s.teams}>{st.w} gagné(s) · {st.l} perdu(s)</Text>
              )}
            </TouchableOpacity>
            {open === c.id ? picks.filter((x) => x.pick_date === c.coupon_date && x.tier === c.tier)
              .map((p) => <PickCard key={p.id} p={p} m={info[p.fixture_id]} />) : null}
            </View>
          );
        }) : <Empty text="Aucun coupon pour l'instant." />}
      </>
    );
  } else {
    title = 'Compte';
    body = (
      <>
        <View style={s.card}>
          <Text style={s.league}>Connecté avec</Text>
          <Text style={s.teams}>{session.user.email}</Text>
          <Text style={s.analysis}>Statut : {isVip ? 'VIP 👑' : 'Gratuit'}</Text>
          {isVip && offerts ? <Text style={s.sel}>+{offerts} jour(s) offert(s)</Text> : null}
        </View>
        {isAdmin ? <Demandes pay={pay} reload={load} /> : null}
        {isAdmin ? <Admin /> : null}
        <TouchableOpacity style={s.outBtn} onPress={() => supabase.auth.signOut()}>
          <Text style={s.outTxt}>Se déconnecter</Text>
        </TouchableOpacity>
        <Text style={s.warn}>
          Les paris ne sont pas sûrs à 100 %. Jouez avec modération. Réservé aux personnes de 18 ans et plus.
        </Text>
      </>
    );
  }

  return (
    <View style={s.flex}>
      <View style={s.header}>
        <Text style={s.date}>{dateDuJour()}</Text>
        <Text style={s.title}>{title}</Text>
        {latest && (tab === 'free' || tab === 'vip') ? (
          <Text style={s.note}>Pronostics du {frDate(latest)}</Text>
        ) : null}
      </View>
      {loading ? (
        <ActivityIndicator color="#22c55e" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={s.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#22c55e" />}
        >
          {error ? <Text style={s.error}>Erreur : {error}</Text> : null}
          {body}
        </ScrollView>
      )}
      <View style={s.tabbar}>
        {TABS.map((t) => (
          <TouchableOpacity key={t.k} style={s.tab} onPress={() => setTab(t.k)}>
            <Text style={s.tabIcon}>{t.i}</Text>
            <Text style={[s.tabTxt, tab === t.k && s.tabOn]}>{t.t}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);

  const [splash, setSplash] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setSplash(false), 15000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, sess) => setSession(sess));
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView style={s.root}>
        {!ready ? (
          <ActivityIndicator color="#22c55e" style={{ marginTop: 80 }} />
        ) : session ? (
          <Main session={session} />
        ) : splash ? (
          <Splash />
        ) : (
          <Login />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b1220' },
  flex: { flex: 1 },
  loginWrap: { flex: 1, justifyContent: 'center', padding: 24 },
  logo: { color: '#22c55e', fontSize: 34, fontWeight: '900', textAlign: 'center' },
  loginSub: { color: '#9ca3af', textAlign: 'center', marginBottom: 40, marginTop: 6 },
  googleBtn: { backgroundColor: '#fff', padding: 16, borderRadius: 12, alignItems: 'center' },
  googleTxt: { color: '#111', fontWeight: '700', fontSize: 16 },
  warn: { color: '#9ca3af', fontSize: 12, textAlign: 'center', marginTop: 24, lineHeight: 18 },
  header: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  date: { color: '#9ca3af', textTransform: 'capitalize', fontSize: 13 },
  title: { color: '#fff', fontSize: 24, fontWeight: '800', marginTop: 2 },
  note: { color: '#9ca3af', fontSize: 12, marginTop: 4, marginBottom: 8 },
  content: { padding: 16, paddingBottom: 24 },
  card: { backgroundColor: '#131c2e', borderRadius: 14, padding: 14, marginBottom: 10 },
  league: { color: '#9ca3af', fontSize: 12 },
  teams: { color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  sel: { color: '#22c55e', fontWeight: '700', flex: 1, paddingRight: 8 },
  odds: { color: '#fbbf24', fontWeight: '800', fontSize: 16 },
  total: { color: '#fbbf24', fontSize: 32, fontWeight: '900', marginTop: 4 },
  analysis: { color: '#9ca3af', fontSize: 12, marginTop: 6 },
  badge: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, fontSize: 12, marginTop: 8 },
  empty: { color: '#9ca3af', textAlign: 'center', marginTop: 40, lineHeight: 20 },
  error: { color: '#ef4444', marginBottom: 10 },
  outBtn: { borderWidth: 1, borderColor: '#ef4444', padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 6 },
  teamRow: { flexDirection: 'row', alignItems: 'center' },
  crest: { width: 22, height: 22, marginRight: 8, resizeMode: 'contain' },
  input: { backgroundColor: '#fff', borderRadius: 10, padding: 12, marginVertical: 10, color: '#111' },
  outTxt: { color: '#ef4444', fontWeight: '700' },
  tabbar: { flexDirection: 'row', backgroundColor: '#0f172a', borderTopWidth: 1, borderTopColor: '#1f2937', paddingVertical: 6 },
  tab: { flex: 1, alignItems: 'center' },
  tabIcon: { fontSize: 20 },
  tabTxt: { color: '#6b7280', fontSize: 11, marginTop: 2 },
  tabOn: { color: '#22c55e', fontWeight: '700' },
});

const OR = '#f2bd4a';
const v = StyleSheet.create({
  hero: { backgroundColor: '#17130a', borderWidth: 1, borderColor: '#7a5c1e', borderRadius: 18, padding: 18, alignItems: 'center' },
  crown: { fontSize: 46 },
  heroTxt: { color: OR, fontSize: 28, fontStyle: 'italic', fontWeight: '700', textAlign: 'center', fontFamily: 'serif' },
  pill: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: OR, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, marginVertical: 12 },
  blanc: { color: '#fff', fontWeight: '700' },
  cote: { color: OR, fontSize: 24, fontWeight: '900' },
  gris: { color: '#a8a296', fontSize: 12, textAlign: 'center', marginVertical: 4 },
  titre: { color: '#fff', fontSize: 17, fontWeight: '800', textAlign: 'center', marginVertical: 16 },
  plans: { flexDirection: 'row', gap: 8 },
  plan: { flex: 1, backgroundColor: '#14141a', borderWidth: 1, borderColor: '#2a2a33', borderRadius: 14, padding: 8, alignItems: 'center' },
  planOn: { borderColor: OR, borderWidth: 2, backgroundColor: '#1d1708' },
  prix: { color: '#fff', fontSize: 24, fontWeight: '900', marginTop: 6 },
  ligne: { color: '#d6d3cc', fontSize: 11, alignSelf: 'flex-start', marginTop: 4 },
  choisir: { color: '#fff', borderWidth: 1, borderColor: '#3a3a44', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 6, marginTop: 'auto', fontWeight: '700' },
  choisirOn: { backgroundColor: OR, borderColor: OR, color: '#111' },
  form: { backgroundColor: '#14141a', borderWidth: 1, borderColor: '#2a2a33', borderRadius: 16, padding: 14, marginVertical: 14 },
  champ: { color: '#fff', borderWidth: 1, borderColor: '#33333d', borderRadius: 10, padding: 12, marginTop: 8 },
  valider: { backgroundColor: OR, borderRadius: 12, padding: 15, alignItems: 'center', marginTop: 12 },
  validerTxt: { color: '#111', fontWeight: '900', fontSize: 16 },
});
