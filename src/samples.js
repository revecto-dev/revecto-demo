/** The bytes of a gallery template's sample PDF in `public/samples/`; rejects when the file cannot be fetched. */
export async function fetchSample(id) {
  const response = await fetch(`/samples/${id}.pdf`);
  if (!response.ok) throw new Error(`/samples/${id}.pdf answered ${response.status}`);
  return response.arrayBuffer();
}
