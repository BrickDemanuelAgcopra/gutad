import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { COURIER_DOC_KINDS, COURIER_DOC_LABELS, DEFAULT_AVAILABILITY, type CourierDocKind } from '@gutad/shared';
import { api, when } from '@/api';
import { useAction, useApi } from '@/hooks';
import { Badge, Button, C, Card, ErrorText, Input, Muted, s } from '@/ui';
import { mimeFor, pickFileOnWeb, uploadMultipart, type PickedFile } from '@/upload';
import { currentPos } from './common';

export function Docs() {
  const { data, reload } = useApi<{ id: string; kind: string; status: string; expiresAt: string | null; reviewNote: string | null; fileId: string | null }[]>('/driver/documents');
  const { run, error } = useAction();
  const [kind, setKind] = useState<string>('LICENSE');
  const [url, setUrl] = useState('');
  const [exp, setExp] = useState('');
  const [file, setFile] = useState<PickedFile | null>(null);
  const [fileUri, setFileUri] = useState('');
  const expiresAt = exp ? new Date(`${exp}T23:59:00Z`).toISOString() : undefined;
  // 16.2-U a scan or photo goes straight to storage; a link still works
  const picked: PickedFile | null = file || (fileUri.length > 7 ? { uri: fileUri, name: fileUri.split('/').pop() || 'document.jpg', type: mimeFor(fileUri) } : null);
  return (
    <Card title="Documents">
      {data?.map((d) => <View key={d.id} style={s.row}><Text>{COURIER_DOC_LABELS[d.kind as CourierDocKind] || d.kind}{d.fileId ? ' · file' : ''}</Text><Text style={{ color: d.status === 'APPROVED' ? C.good : d.status === 'PENDING' ? C.warn : C.bad }}>{d.status.toLowerCase()}{d.expiresAt ? ` · ${new Date(d.expiresAt).toLocaleDateString()}` : ''}</Text></View>)}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>{COURIER_DOC_KINDS.map((k) => <Button key={k} title={COURIER_DOC_LABELS[k]} variant={kind === k ? 'primary' : 'secondary'} onPress={() => setKind(k)} />)}</View>
      {Platform.OS === 'web' ? <Button title={file ? `File: ${file.name}` : 'Choose a file (PDF or photo)'} variant="secondary" onPress={() => run(async () => setFile(await pickFileOnWeb()))} /> : <Input label="File on this phone (file:// or content:// from Files / Share)" autoCapitalize="none" value={fileUri} onChangeText={setFileUri} />}
      {!picked && <Input label="…or a link to the scanned file" autoCapitalize="none" value={url} onChangeText={setUrl} />}
      <Input label="Expiry (YYYY-MM-DD)" value={exp} onChangeText={setExp} />
      <ErrorText msg={error} />
      <Button title="Upload" disabled={!picked && url.length < 4} onPress={() => run(async () => { if (picked) await uploadMultipart('/driver/documents/upload', picked, { kind, expiresAt }); else await api.post('/driver/documents', { kind, fileUrl: url, expiresAt }); setUrl(''); setExp(''); setFile(null); setFileUri(''); await reload(); })} />
      <Muted>Files are stored privately; only you and Gutad’s courier team can open them.</Muted>
    </Card>
  );
}

export function Shifts({ onChange }: { onChange: () => void }) {
  const { data, reload } = useApi<{ id: string; startsAt: string; endsAt: string; status?: string; checkedInAt?: string | null }[]>('/driver/shifts');
  const { run, error } = useAction();
  const [day, setDay] = useState(new Date().toISOString().slice(0, 10));
  const [from, setFrom] = useState('17:00');
  const [to, setTo] = useState('21:00');
  return (
    <Card title="Shifts">
      {data?.map((x) => {
        const now = Date.now();
        const checkedIn = x.status === 'CHECKED_IN' || !!x.checkedInAt;
        const canCheckIn = !checkedIn && now >= new Date(x.startsAt).getTime() - DEFAULT_AVAILABILITY.checkInEarlyMinutes * 60_000 && now < new Date(x.endsAt).getTime();
        return (
          <View key={x.id} style={s.row}>
            <Text style={{ flex: 1 }}>{when(x.startsAt)} – {new Date(x.endsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
            {checkedIn ? <Badge text="Checked in" tone="good" /> : canCheckIn ? <Button title="Check in" onPress={() => run(async () => { const p = await currentPos(); if (!p) throw new Error('Allow location access to check in'); await api.post(`/driver/shifts/${x.id}/check-in`, p); await reload(); onChange(); })} /> : <Button title="Cancel" variant="ghost" onPress={() => run(async () => { await api.delete(`/driver/shifts/${x.id}`); await reload(); })} />}
          </View>
        );
      })}
      {!data?.length && <Muted>No shifts booked.</Muted>}
      <Input label="Day (YYYY-MM-DD)" value={day} onChangeText={setDay} />
      <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Input label="From" value={from} onChangeText={setFrom} /></View><View style={{ flex: 1 }}><Input label="To" value={to} onChangeText={setTo} /></View></View>
      <ErrorText msg={error} />
      <Button title="Add shift" onPress={() => run(async () => { await api.post('/driver/shifts', { startsAt: new Date(`${day}T${from}`).toISOString(), endsAt: new Date(`${day}T${to}`).toISOString() }); await reload(); })} />
    </Card>
  );
}
