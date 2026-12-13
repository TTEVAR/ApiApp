import * as Location from 'expo-location';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, SafeAreaView, StyleSheet, Text as RNText, TouchableOpacity, View, TextProps,  } from 'react-native';
import { useFonts } from 'expo-font';



const API = 'https://earthquake.usgs.gov/fdsnws/event/1/query';



const GREEN = '#00ff41';
const DIM_GREEN = '#2e9e4f';

const Text = (props: TextProps) => (
  <RNText {...props} style={[{ color: GREEN, fontFamily: 'Interceptor' }, props.style]} />
);


interface Place { name: string; lat: number; lon: number }
const PLACES: Place[] = [
  { name: 'Los Angeles', lat: 34.05, lon: -118.24 },
  { name: 'Tokyo', lat: 35.68, lon: 139.69 },
  { name: 'Istanbul', lat: 41.01, lon: 28.98 },
  { name: 'Santiago', lat: -33.45, lon: -70.67 },
];
const RADII = [100, 300, 1000]; 
const MAGS = [2.5, 4, 5]; 
type SortBy = 'newest' | 'strongest' | 'nearest';

interface Quake {
  id: string;
  mag: number;
  place: string;
  time: number; 
  url: string;
  distanceKm: number; 
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

function magLabel(m: number): { text: string; color: string } {
  if (m >= 7) return { text: 'Major', color: '#8b0000' };
  if (m >= 6) return { text: 'Strong', color: '#d9381e' };
  if (m >= 5) return { text: 'Moderate', color: '#e8832a' };
  if (m >= 4) return { text: 'Light', color: '#d4a72c' };
  return { text: 'Minor', color: '#6a9955' };
}

function timeAgo(ms: number): string {
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 60) return `${min} min ago`;
  if (min < 60 * 24) return `${Math.round(min / 60)} h ago`;
  return `${Math.round(min / 1440)} d ago`;
}

async function fetchQuakes(p: Place, radiusKm: number, minMag: number): Promise<Quake[]> {
  const start = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const url = `${API}?format=geojson&starttime=${start}&latitude=${p.lat}&longitude=${p.lon}` +
    `&maxradiuskm=${radiusKm}&minmagnitude=${minMag}&orderby=time&limit=200`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`USGS returned HTTP ${res.status}`);
  const json = await res.json();
  return json.features.map((f: any): Quake => ({
    id: f.id,
    mag: f.properties.mag,
    place: f.properties.place ?? 'Unknown location',
    time: f.properties.time,
    url: f.properties.url,
    distanceKm: distanceKm(p.lat, p.lon, f.geometry.coordinates[1], f.geometry.coordinates[0]),
  }));
}

const Chips = <T,>({ items, value, onPick, label }: { items: T[]; value: T; onPick: (v: T) => void; label: (v: T) => string }) => (
  <View style={styles.chips}>
    {items.map((it) => (
      <TouchableOpacity key={label(it)} onPress={() => onPick(it)} style={[styles.chip, it === value && styles.chipOn]}>
        <Text style={it === value ? { color: '#fff' } : undefined}>{label(it)}</Text>
      </TouchableOpacity>
    ))}
  </View>
);

export default function App() {
  const [fontsLoaded] = useFonts({ Interceptor: require('./assets/fonts/Interceptor.otf') });
  const [place, setPlace] = useState<Place>(PLACES[0]);
  const [radius, setRadius] = useState(300);
  const [minMag, setMinMag] = useState(2.5);
  const [sortBy, setSortBy] = useState<SortBy>('newest');
  const [quakes, setQuakes] = useState<Quake[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const runId = useRef(0);

  useEffect(() => {
    const id = ++runId.current;
    setLoading(true);
    setError('');
    fetchQuakes(place, radius, minMag)
      .then((q) => id === runId.current && setQuakes(q))
      .catch((e) => id === runId.current && (setQuakes([]), setError(e.message)))
      .finally(() => id === runId.current && setLoading(false));
  }, [place, radius, minMag]);

  const useMyLocation = async () => {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return setError('Location permission denied. Pick a city instead.');
    const pos = await Location.getCurrentPositionAsync({});
    setPlace({ name: 'My location', lat: pos.coords.latitude, lon: pos.coords.longitude });
  };

  const sorted = useMemo(() => {
    const q = [...quakes];
    if (sortBy === 'newest') q.sort((a, b) => b.time - a.time);
    if (sortBy === 'strongest') q.sort((a, b) => b.mag - a.mag);
    if (sortBy === 'nearest') q.sort((a, b) => a.distanceKm - b.distanceKm);
    return q;
  }, [quakes, sortBy]);

  if (!fontsLoaded) return null;

  const strongest = quakes.reduce<Quake | null>((best, q) => (!best || q.mag > best.mag ? q : best), null);

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.heading}>Quakes near {place.name}</Text>
      <Text style={styles.sub}>Last 7 days · USGS</Text>

      <View style={styles.chips}>
        {PLACES.map((p) => (
          <TouchableOpacity key={p.name} onPress={() => setPlace(p)} style={[styles.chip, p.name === place.name && styles.chipOn]}>
            <Text style={p.name === place.name ? { color: '#fff' } : undefined}>{p.name}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity onPress={useMyLocation} style={[styles.chip, place.name === 'My location' && styles.chipOn]}>
          <Text style={place.name === 'My location' ? { color: '#fff' } : undefined}>My location</Text>
        </TouchableOpacity>
      </View>
      <Chips items={RADII} value={radius} onPick={setRadius} label={(r) => `${r} km`} />
      <Chips items={MAGS} value={minMag} onPick={setMinMag} label={(m) => `M ${m}+`} />
      <Chips items={['newest', 'strongest', 'nearest'] as SortBy[]} value={sortBy} onPick={setSortBy} label={(s) => s} />

      {loading && <ActivityIndicator style={{ margin: 8 }} />}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!loading && !error && (
        <Text style={styles.summary}>
          {quakes.length === 0
            ? 'No earthquakes in this area and period. Try a bigger radius or lower magnitude.'
            : `${quakes.length} earthquakes. Strongest: M ${strongest!.mag.toFixed(1)}, ${Math.round(strongest!.distanceKm)} km away.`}
        </Text>
      )}

      <FlatList
        data={sorted}
        keyExtractor={(q) => q.id}
        renderItem={({ item }) => {
          const { text, color } = magLabel(item.mag);
          return (
            <TouchableOpacity style={styles.card} onPress={() => Linking.openURL(item.url)}>
              <View style={[styles.badge, { backgroundColor: color }]}>
                <Text style={styles.badgeMag}>{item.mag.toFixed(1)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.place}>{item.place}</Text>
                <Text style={styles.meta}>{text} · {Math.round(item.distanceKm)} km from you · {timeAgo(item.time)}</Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, paddingTop: 48, backgroundColor: '#000000' },
  heading: { fontSize: 22, fontWeight: 'bold' },
  sub: { color: '#185c07', marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16, borderWidth: 1, borderColor: '#1ef302' },
  chipOn: { backgroundColor: '#14e701' },
  summary: { color: '#0b5511', marginVertical: 6 },
  card: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: '#000000', padding: 10, borderRadius: 8, marginBottom: 8 },
  badge: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  badgeMag: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  place: { fontSize: 12, fontWeight: '600' },
  meta: { color: '#0a410f', marginTop: 2 },
  error: { color: '#a33', marginVertical: 6 },
});
