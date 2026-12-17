export function ClientApp({ segments }: { segments: string[] }) {
  return <main style={{ padding: 40 }}>Client placeholder: {segments.join("/")}</main>;
}
