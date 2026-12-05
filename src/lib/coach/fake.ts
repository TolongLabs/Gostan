import type { CarSnapshot } from './snapshot'

export type CoachLanguage = 'en' | 'ms'
export type CoachAnswer = { text: string; chip: { label: string; value: string } | null; source: 'offline' }

function clearanceChip(snap: CarSnapshot, language: CoachLanguage) {
  return {
    label: language === 'ms' ? 'Jarak ke bebendul' : 'Kerb clearance',
    value: `${snap.kerbClearance.toFixed(2)} m`
  }
}

function turnTiming(offset: number, language: CoachLanguage) {
  if (language === 'ms') return offset > 0 ? 'lewat' : 'awal'
  return offset > 0 ? 'later' : 'earlier'
}

export function measuredChip(snap: CarSnapshot, language: CoachLanguage): CoachAnswer['chip'] {
  if (snap.moving) return null
  if (snap.turnOffset === null) return clearanceChip(snap, language)
  const distance = `${Math.abs(snap.turnOffset).toFixed(2)} m`
  return {
    label: language === 'ms' ? 'Pusing berbanding rujukan' : 'Turn vs reference',
    value: snap.turnOffset === 0 ? distance : `${distance} ${turnTiming(snap.turnOffset, language)}`
  }
}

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
  const chip = measuredChip(snap, language)
  if (!chip) {
    return answer(
      ms
        ? 'Berhenti dulu, kemudian tanya lagi. Saya tak beri masa atau jarak semasa kereta bergerak.'
        : "Stop first, then ask me again. I don't give timing or distance while you're moving."
    )
  }

  const asksClearance = /kerb|curb|bebendul|tepi jalan/i.test(question)
  if (asksClearance || snap.turnOffset === null) {
    const clearance = snap.turnOffset === null ? chip : clearanceChip(snap, language)
    const reading = ms ? `Jarak ke bebendul ialah ${clearance.value}.` : `Kerb clearance is ${clearance.value}.`
    if (asksClearance) {
      const contact = ms ? 'Tayar belakang tersentuh bebendul.' : 'The rear wheel touched the kerb.'
      return answer(snap.lastContact === 'kerb' ? `${reading} ${contact}` : reading, clearance)
    }
    const prompt = ms
      ? 'Saya belum nampak awak mula pusing. Undur perlahan, pusing bila sedia, kemudian tanya lagi.'
      : "I haven't seen you start the turn yet. Reverse slowly, turn when you're ready, then ask me again."
    return answer(`${prompt} ${reading}`, clearance)
  }

  if (snap.turnOffset === 0) {
    const text = ms
      ? `Awak mula pusing tepat pada titik rujukan. Bezanya ${chip.value}.`
      : `You started turning at the reference point. The difference was ${chip.value}.`
    return answer(text, chip)
  }
  const retry = turnTiming(-snap.turnOffset, language)
  const distance = Math.abs(snap.turnOffset).toFixed(2)
  const text = ms
    ? `Awak mula pusing ${distance} m lebih ${turnTiming(snap.turnOffset, language)} daripada rujukan. ` +
      `Cuba semula dan mula pusing lebih ${retry} sedikit.`
    : `You started turning ${chip.value} than the reference. On the retry, start the turn a little ${retry}.`
  return answer(text, chip)
}
