export async function createSession(snapshot) {
  const response = await fetch('/api/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: snapshot,
  })
  if (!response.ok) throw new Error('Не удалось создать сессию. Попробуйте ещё раз.')
  return (await response.json()).path
}
