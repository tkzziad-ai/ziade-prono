import 'react-native-url-polyfill/auto';
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, ActivityIndicator,
  RefreshControl, StyleSheet, Alert,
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

function PickCard({ p }) {
  const b = badge(p.result);
  return (
    <View style={s.card}>
      <Text style={s.league}>{p.league} · {heure(p.kickoff)}</Text>
      <Text style={s.teams}>{p.home_team} - {p.away_team}</Text>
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

function Main({ session }) {
  const uid = session.user.id;
  const [tab, setTab] = useState('home');
  const [picks, setPicks] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [isVip, setIsVip] = useState(false);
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
        supabase.from('profiles').select('vip_until').eq('id', uid).maybeSingle(),
      ]);
      if (p.error) throw p.error;
      if (c.error) throw c.error;
      setPicks(p.data || []);
      setCoupons(c.data || []);
      const v = pr.data && pr.data.vip_until;
      setIsVip(!!v && new Date(v) > new Date());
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
  const matches = [...new Map(day.map((x) => [x.fixture_id, x])).values()];

  const stats = (d, tier) => {
    const l = picks.filter((x) => x.pick_date === d && x.tier === tier);
    return {
      w: l.filter((x) => x.result === 'won').length,
      l: l.filter((x) => x.result === 'lost').length,
    };
  };

  const vipDone = coupons.filter((c) => c.tier === 'vip' && c.result !== 'pending');
  const vipWon = vipDone.filter((c) => c.result === 'won').length;

  let title = '';
  let body = null;

  if (tab === 'home') {
    title = 'Accueil';
    body = matches.length ? matches.map((m) => (
      <View key={m.fixture_id} style={s.card}>
        <Text style={s.league}>{m.league} · {heure(m.kickoff)}</Text>
        <Text style={s.teams}>{m.home_team} - {m.away_team}</Text>
      </View>
    )) : <Empty text="Aucun match pour l'instant. Reviens plus tard." />;
  } else if (tab === 'free') {
    title = 'Paris gratuit';
    body = free.length ? free.map((p) => <PickCard key={p.id} p={p} />)
      : <Empty text="Pas encore de pronostics gratuits aujourd'hui." />;
  } else if (tab === 'vip') {
    title = 'VIP';
    if (!isVip) {
      body = (
        <View style={s.card}>
          <Text style={s.teams}>👑 Réservé aux membres VIP</Text>
          <Text style={s.analysis}>
            Le VIP propose chaque jour une sélection prudente, avec des cotes entre 1,20 et 1,25. L'accès VIP arrive bientôt.
          </Text>
        </View>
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
          {vip.map((p) => <PickCard key={p.id} p={p} />)}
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
            <View key={c.id} style={s.card}>
              <Text style={s.league}>{frDate(c.coupon_date)} · {isV ? 'VIP' : 'Gratuit'}</Text>
              {isV ? (
                <>
                  <Text style={s.teams}>Cote totale : {c.total_odds ? Number(c.total_odds).toFixed(2) : '-'}</Text>
                  <Text style={[s.badge, { color: b.c, borderColor: b.c }]}>{b.t}</Text>
                </>
              ) : (
                <Text style={s.teams}>{st.w} gagné(s) · {st.l} perdu(s)</Text>
              )}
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
        </View>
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
        {latest && tab !== 'account' && tab !== 'coupons' ? (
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
  outTxt: { color: '#ef4444', fontWeight: '700' },
  tabbar: { flexDirection: 'row', backgroundColor: '#0f172a', borderTopWidth: 1, borderTopColor: '#1f2937', paddingVertical: 6 },
  tab: { flex: 1, alignItems: 'center' },
  tabIcon: { fontSize: 20 },
  tabTxt: { color: '#6b7280', fontSize: 11, marginTop: 2 },
  tabOn: { color: '#22c55e', fontWeight: '700' },
});
