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
