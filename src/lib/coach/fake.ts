import type { CarSnapshot } from './snapshot'

export type CoachLanguage = 'en' | 'ms'
export type CoachAnswer = { text: string; chip: { label: string; value: string } | null; source: 'offline' }

export function offlineAnswer(question: string, snap: CarSnapshot, language: CoachLanguage): CoachAnswer {
  const ms = language === 'ms'
  const answer = (text: string, chip: CoachAnswer['chip'] = null): CoachAnswer => ({ text, chip, source: 'offline' })

  if (/pass|lulus|jpj|exam|ujian/i.test(question)) {
    return answer(
      ms
        ? 'Ini latihan sahaja, bukan pemarkahan rasmi JPJ. Saya tak boleh ramal awak akan lulus. Tanya pengajar awak.'
        : "This is practice only, without official JPJ scoring. I can't say whether you'll pass. Ask your instructor."
    )
  }
  if (/drive for me|pandu(kan)? untuk saya|you drive/i.test(question)) {
    return answer(
      ms ? 'Saya tak boleh pandu untuk awak. Awak yang memandu.' : "I can't drive for you. You're the driver."
    )
  }
  if (snap.moving) {
    return answer(
      ms
        ? 'Berhenti dulu, kemudian tanya lagi. Saya tak beri masa atau jarak semasa kereta bergerak.'
        : "Stop first, then ask me again. I don't give timing or distance while you're moving."
    )
  }

  const clearance = { label: ms ? 'Jarak ke bebendul' : 'Kerb clearance', value: `${snap.kerbClearance.toFixed(2)} m` }
  const reading = ms ? `Jarak ke bebendul ialah ${clearance.value}.` : `Kerb clearance is ${clearance.value}.`
  if (/kerb|curb|bebendul|tepi jalan/i.test(question)) {
    const contact = ms ? 'Tayar belakang tersentuh bebendul.' : 'The rear wheel touched the kerb.'
    return answer(snap.lastContact === 'kerb' ? `${reading} ${contact}` : reading, clearance)
  }
  if (snap.turnOffset === null) {
    const prompt = ms
      ? 'Saya belum nampak awak mula pusing. Undur perlahan, pusing bila sedia, kemudian tanya lagi.'
      : "I haven't seen you start the turn yet. Reverse slowly, turn when you're ready, then ask me again."
    return answer(`${prompt} ${reading}`, clearance)
  }

  const label = ms ? 'Pusing berbanding rujukan' : 'Turn vs reference'
  const distance = `${Math.abs(snap.turnOffset).toFixed(2)} m`
  if (snap.turnOffset === 0) {
    const text = ms
      ? `Awak mula pusing tepat pada titik rujukan. Bezanya ${distance}.`
      : `You started turning at the reference point. The difference was ${distance}.`
    return answer(text, { label, value: distance })
  }
  const later = snap.turnOffset > 0
  const late = ms ? 'lewat' : 'later'
  const early = ms ? 'awal' : 'earlier'
  const timing = later ? late : early
  const retry = later ? early : late
  const text = ms
    ? `Awak mula pusing ${distance} lebih ${timing} daripada rujukan. ` +
      `Cuba semula dan mula pusing lebih ${retry} sedikit.`
    : `You started turning ${distance} ${timing} than the reference. On the retry, start the turn a little ${retry}.`
  return answer(text, { label, value: `${distance} ${timing}` })
}
