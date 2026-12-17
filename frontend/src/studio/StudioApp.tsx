export function StudioApp({ segments }: { segments: string[] }) {
  return <main style={{ padding: 40 }}>Studio placeholder: {segments.join("/")}</main>;
}
