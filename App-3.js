import 'react-native-url-polyfill/auto';
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, ActivityIndicator,
  RefreshControl, StyleSheet, Alert, Image, TextInput, Linking, Share,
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
  const x = m || p;
  return (
    <View style={s.card}>
      <Text style={s.league}>{x.league} · 🕒 {heure(x.kickoff)}</Text>
      <View style={n.duel}>
        {['home', 'away'].map((k) => (
          <View key={k} style={n.camp}>
            {x[k + '_logo'] ? <Image source={{ uri: x[k + '_logo'] }} style={n.logo} /> : <View style={n.logo} />}
            <Text style={n.nom}>{x[k + '_team']}</Text>
            <Text style={s.odds}>{x['score_' + k] ?? ''}</Text>
          </View>
        ))}
      </View>
      <View style={n.sep}>
        <Text style={s.sel}>⚽ {selLabel(p)}</Text>
        <Text style={n.cote}>{Number(p.odds).toFixed(2)}</Text>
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

const fini = (m) => ['FT', 'AET', 'PEN'].includes(m.status) || (m.score_home != null && new Date(m.kickoff) < new Date(Date.now() - 2 * 3600000));
const FILTRES = [['tous', 'Tous'], ['avenir', 'À venir'], ['finis', 'Terminés']];
const GRANDS = ['Champions League', 'Premier League', 'La Liga', 'Serie A', 'Bundesliga', 'Ligue 1', 'Europa League'];

function Logo({ uri, size }) {
  return uri ? <Image source={{ uri }} style={{ width: size, height: size, resizeMode: 'contain' }} />
    : <View style={{ width: size, height: size }} />;
}

function Accueil({ matches, picks, count, more }) {
  const [filtre, setFiltre] = useState('tous');
  const [q, setQ] = useState('');
  const liste = matches.filter((m) =>
    (filtre === 'tous' || (filtre === 'finis' ? fini(m) : !fini(m) && new Date(m.kickoff) > new Date())) &&
    `${m.home_team} ${m.away_team} ${m.league} ${m.country || ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  // match à la une : un match du coupon gratuit, sinon un grand championnat
  const une = matches.find((m) => picks.some((p) => p.fixture_id === m.fixture_id))
    || matches.find((m) => GRANDS.includes(m.league) && !fini(m)) || matches[0];
  const score = (m) => m.score_home != null;
  return (
    <View>
      <TextInput style={h.recherche} placeholder="🔍 Équipe ou championnat" placeholderTextColor="#6b7280" value={q} onChangeText={setQ} />
      <View style={h.filtres}>
        {FILTRES.map(([k, t]) => (
          <TouchableOpacity key={k} style={[h.filtre, filtre === k && h.filtreOn]} onPress={() => setFiltre(k)}>
            <Text style={[h.filtreTxt, filtre === k && { color: '#04130a' }]}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {une && !q && filtre === 'tous' ? (
        <View style={h.une}>
          <Text style={h.ligue}>{une.league}</Text>
          <View style={h.duel}>
            <View style={h.camp}><Logo uri={une.home_logo} size={64} /><Text style={h.nom}>{une.home_team}</Text></View>
            <View style={{ alignItems: 'center' }}>
              <Text style={h.grand}>{score(une) ? `${une.score_home} - ${une.score_away}` : heure(une.kickoff)}</Text>
              <Text style={h.petit}>{fini(une) ? 'Terminé' : 'Match du jour'}</Text>
            </View>
            <View style={h.camp}><Logo uri={une.away_logo} size={64} /><Text style={h.nom}>{une.away_team}</Text></View>
          </View>
        </View>
      ) : null}
      <Text style={h.titre}>Matchs du jour ({liste.length})</Text>
      {liste.slice(0, count).map((m) => (
        <View key={m.fixture_id} style={h.ligneMatch}>
          <View style={h.gauche}>
            <Text style={h.petit} numberOfLines={2}>{m.league}</Text>
            <Text style={h.heure}>{heure(m.kickoff)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            {['home', 'away'].map((k) => (
              <View key={k} style={h.equipe}>
                <Logo uri={m[k + '_logo']} size={24} />
                <Text style={h.nomListe} numberOfLines={1}>{m[k + '_team']}</Text>
                <Text style={h.but}>{m['score_' + k] ?? ''}</Text>
              </View>
            ))}
          </View>
        </View>
      ))}
      {!liste.length ? <Empty text="Aucun match à afficher." /> : null}
      {count < liste.length ? (
        <TouchableOpacity style={s.googleBtn} onPress={more}><Text style={s.googleTxt}>Voir plus ({liste.length - count})</Text></TouchableOpacity>
      ) : null}
    </View>
  );
}

function Gratuit({ picks, info }) {
  const [f, setF] = useState('tous');
  const l = picks.filter((p) => f === 'tous' || p.result === f);
  return (
    <View>
      <View style={h.filtres}>
        {[['tous', 'Tous'], ['won', '✓ Gagnés'], ['pending', '🕒 En attente']].map(([k, t]) => (
          <TouchableOpacity key={k} style={[h.filtre, f === k && h.filtreOn]} onPress={() => setF(k)}>
            <Text style={[h.filtreTxt, f === k && { color: '#04130a' }]}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {l.map((p) => <PickCard key={p.id} p={p} m={info[p.fixture_id]} />)}
      {!l.length ? <Empty text="Aucun pronostic à afficher." /> : <Text style={s.note}>{picks.length} pronostic(s) gratuit(s)</Text>}
    </View>
  );
}

function Coupons({ coupons, picks, info }) {
  const [open, setOpen] = useState(null);
  const finis = coupons.filter((c) => c.result === 'won' || c.result === 'lost');
  const gagnes = finis.filter((c) => c.result === 'won').length;
  const i = finis.findIndex((c) => c.result !== 'won');
  const serie = i < 0 ? finis.length : i;
  const stats = [
    [finis.length ? Math.round((gagnes * 100) / finis.length) + '%' : '—', 'Réussite', '#12301f'],
    [String(serie), 'Série en cours', '#12233d'],
    [String(gagnes), 'Gagnés', '#33240d'],
  ];
  return (
    <View>
      <View style={n.stats}>
        {stats.map(([val, t, c]) => (
          <View key={t} style={[n.stat, { backgroundColor: c }]}><Text style={n.val}>{val}</Text><Text style={s.league}>{t}</Text></View>
        ))}
      </View>
      <Text style={h.titre}>Historique des coupons</Text>
      {coupons.map((c) => {
        const l = picks.filter((x) => x.pick_date === c.coupon_date && x.tier === c.tier);
        const b = badge(c.result);
        const vip = c.tier === 'vip';
        return (
          <View key={c.id}>
            <TouchableOpacity style={[s.card, n.coupon, { borderLeftColor: b.c }]} onPress={() => setOpen(open === c.id ? null : c.id)}>
              <View style={n.entre}>
                <Text style={s.league}>📅 {frDate(c.coupon_date)}</Text>
                <Text style={[n.tag, { color: vip ? '#f2bd4a' : '#7dbbff' }]}>{vip ? '👑 VIP' : '🎁 Gratuit'}</Text>
              </View>
              {c.total_odds ? <><Text style={s.league}>Cote totale</Text><Text style={n.val}>{Number(c.total_odds).toFixed(2)}</Text></> : null}
              <Text style={{ color: b.c, fontWeight: '700', marginTop: 4 }}>
                {b.t}{l.length ? ` · ${l.filter((x) => x.result === 'won').length} gagné(s) - ${l.filter((x) => x.result === 'lost').length} perdu(s)` : ''}
              </Text>
              <Text style={[s.sel, { marginTop: 10 }]}>{open === c.id ? 'Masquer ▲' : 'Voir les matchs ›'}</Text>
            </TouchableOpacity>
            {open === c.id ? l.map((p) => <PickCard key={p.id} p={p} m={info[p.fixture_id]} />) : null}
          </View>
        );
      })}
      {!coupons.length ? <Empty text="Aucun coupon pour l’instant." /> : null}
    </View>
  );
}

function Compte({ email, isVip, offerts, passerVip }) {
  const lignes = [
    ['💬', 'Support WhatsApp', () => Linking.openURL('https://wa.me/237692220285')],
    ['🔗', 'Partager l’app', () => Share.share({ message: 'Ziade Pronos : https://tkzziad-ai.github.io/Ziade-site/' })],
    ['📄', 'Conditions d’utilisation', () => Alert.alert('Conditions', 'Réservé aux 18 ans et plus. Les pronostics sont des avis : aucun gain n’est garanti. Misez uniquement ce que vous pouvez perdre.')],
  ];
  return (
    <View>
      <View style={s.card}>
        <View style={n.profil}>
          <View style={n.avatar}><Text style={n.lettre}>{(email || '?')[0].toUpperCase()}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={s.teams}>{email}</Text>
            <Text style={s.analysis}>{isVip ? 'VIP 👑' : '● Gratuit'}{isVip && offerts ? ` · +${offerts} jour(s) offert(s)` : ''}</Text>
          </View>
        </View>
        {!isVip ? <TouchableOpacity style={n.or} onPress={passerVip}><Text style={n.orTxt}>👑 Passer VIP ›</Text></TouchableOpacity> : null}
      </View>
      <View style={s.card}>
        {lignes.map(([i, t, go]) => (
          <TouchableOpacity key={t} style={[n.entre, n.item]} onPress={go}>
            <Text style={s.teams}>{i}  {t}</Text><Text style={s.league}>›</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const CHAINE = 'https://whatsapp.com/channel/0029VbELxbC8V0ttIp92q53x';

function Chaine() {
  return (
    <TouchableOpacity style={{ backgroundColor: '#1f9e50', borderRadius: 12, padding: 13, alignItems: 'center', marginBottom: 10 }}
      onPress={() => Linking.openURL(CHAINE)}>
      <Text style={{ color: '#fff', fontWeight: '800' }}>📢 Rejoindre ma chaîne WhatsApp</Text>
    </TouchableOpacity>
  );
}

function Sponsor() {
  const [x, setX] = useState(null);
  useEffect(() => {
    supabase.from('sponsors').select('*').eq('actif', true).order('id', { ascending: false }).limit(1)
      .then(({ data }) => setX(data && data[0]));
  }, []);
  if (!x) return null;
  return (
    <TouchableOpacity style={{ marginBottom: 12 }} onPress={() => x.lien && Linking.openURL(x.lien)}>
      <Text style={{ color: '#6b7280', fontSize: 10, marginBottom: 3 }}>Publicité</Text>
      <Image source={{ uri: x.image }} style={{ width: '100%', aspectRatio: 3, borderRadius: 12 }} />
    </TouchableOpacity>
  );
}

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
            <Text style={v.gris}>Payez au {NUMERO_PAIEMENT} par Orange Money ou Wave, puis confirmez.</Text>
            <Text style={v.champ}>🎟️ 1 {PLANS.find((x) => x.k === formule).f}</Text>
            {bloque ? <Text style={s.error}>Pas de pass jour disponible maintenant : ne payez pas 500 F.</Text> : null}
            <TextInput style={v.champ} placeholder="📞 Numéro qui a payé" placeholderTextColor="#8b8578" value={numero} onChangeText={setNumero} keyboardType="phone-pad" />
            <TextInput style={v.champ} placeholder="📄 Référence de la transaction" placeholderTextColor="#8b8578" value={ref} onChangeText={setRef} autoCapitalize="characters" />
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
    body = <><Sponsor /><Chaine /><Accueil matches={today} picks={free} count={count} more={() => setCount(count + 50)} /></>;
  } else if (tab === 'free') {
    title = 'Paris gratuit';
    body = <Gratuit picks={free} info={info} />;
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
    body = <Coupons coupons={coupons} picks={picks} info={info} />;
  } else {
    title = 'Compte';
    body = (
      <>
        <Chaine />
        <Compte email={session.user.email} isVip={isVip} offerts={offerts} passerVip={() => setTab('vip')} />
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

const h = StyleSheet.create({
  recherche: { backgroundColor: '#14141a', borderRadius: 12, padding: 12, color: '#fff', marginBottom: 10 },
  filtres: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  filtre: { borderWidth: 1, borderColor: '#2a2a33', borderRadius: 20, paddingHorizontal: 18, paddingVertical: 9 },
  filtreOn: { backgroundColor: '#22d36a', borderColor: '#22d36a' },
  filtreTxt: { color: '#fff', fontWeight: '700' },
  une: { backgroundColor: '#0d4a2f', borderWidth: 1, borderColor: '#1f8a55', borderRadius: 20, padding: 16, marginBottom: 16 },
  ligue: { color: '#fff', fontWeight: '800', fontSize: 16, marginBottom: 12 },
  duel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  camp: { flex: 1, alignItems: 'center' },
  nom: { color: '#fff', fontWeight: '700', textAlign: 'center', marginTop: 8 },
  grand: { color: '#fff', fontSize: 32, fontWeight: '900' },
  petit: { color: '#9ca3af', fontSize: 12 },
  titre: { color: '#fff', fontSize: 18, fontWeight: '800', marginBottom: 10 },
  ligneMatch: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#14141a', borderRadius: 14, padding: 12, marginBottom: 8 },
  gauche: { width: 96, paddingRight: 8 },
  heure: { color: '#22d36a', fontWeight: '700', marginTop: 2 },
  equipe: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  nomListe: { color: '#fff', flex: 1 },
  but: { color: '#22d36a', fontWeight: '900', fontSize: 16 },
});

const n = StyleSheet.create({
  duel: { flexDirection: 'row', marginVertical: 10 },
  camp: { flex: 1, alignItems: 'center' },
  logo: { width: 48, height: 48, resizeMode: 'contain' },
  nom: { color: '#fff', fontWeight: '700', textAlign: 'center', marginTop: 6 },
  sep: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#24304a', paddingTop: 10 },
  cote: { color: '#f2bd4a', fontWeight: '900', fontSize: 16, borderWidth: 1, borderColor: '#7a5c1e', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4 },
  stats: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  stat: { flex: 1, borderRadius: 14, padding: 12 },
  val: { color: '#fff', fontSize: 24, fontWeight: '900' },
  coupon: { borderLeftWidth: 4 },
  entre: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tag: { fontWeight: '800', fontSize: 12 },
  profil: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#3b23c4', alignItems: 'center', justifyContent: 'center' },
  lettre: { color: '#fff', fontSize: 28, fontWeight: '900' },
  or: { backgroundColor: '#f2bd4a', borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 14 },
  orTxt: { color: '#111', fontWeight: '900' },
  item: { paddingVertical: 12 },
});
