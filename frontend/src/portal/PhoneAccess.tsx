import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Smartphone, X } from "lucide-react";
import { portalApi } from "@/portal/api";

/** LAN address of this page, for phones on the same Wi-Fi. */
export function usePhoneUrl(path: string = window.location.hash || "#/client") {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const host = window.location.hostname;
    const port = window.location.port;
    if (host !== "localhost" && host !== "127.0.0.1") { setUrl(`${window.location.origin}/${path}`); return; }
    const lanHost = import.meta.env.VITE_LAN_HOST as string | undefined; // set by start-client.ps1 -Local
    if (lanHost) { setUrl(`${window.location.protocol}//${lanHost}${port ? `:${port}` : ""}/${path}`); return; }
    portalApi.meta().then((meta) => {
      const address = meta.lan_addresses[0];
      setUrl(address ? `${window.location.protocol}//${address}${port ? `:${port}` : ""}/${path}` : null);
    }).catch(() => setUrl(null));
  }, [path]);
  return url;
}

/** Button that opens a QR code for opening the current view on a phone. */
export function PhoneAccess({ path, label = "Open on phone" }: { path?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const url = usePhoneUrl(path);
  const [image, setImage] = useState("");
  useEffect(() => {
    if (!url || !open) return;
    QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: "#10140f", light: "#f0eee1" } }).then(setImage).catch(() => setImage(""));
  }, [url, open]);
  return <>
    <button type="button" className="phone-access-button" onClick={() => setOpen(true)}><Smartphone size={15} /> <span>{label}</span></button>
    {open && <div className="phone-access-backdrop" role="dialog" aria-modal="true" aria-label="Open on your phone" onClick={() => setOpen(false)}>
      <div className="phone-access-card" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="phone-access-close" aria-label="Close" onClick={() => setOpen(false)}><X size={16} /></button>
        <h2>Open on your phone</h2>
        {url ? <>
          <p>Connect your phone to the <strong>same Wi-Fi</strong> as this computer, then scan:</p>
          {image ? <img src={image} width={240} height={240} alt={`QR code for ${url}`} /> : <div className="phone-access-qr-placeholder" />}
          <code>{url}</code>
          <p className="phone-access-hint">On the phone choose “Add to Home Screen” to use it like an app.</p>
        </> : <p>No Wi-Fi/LAN address found. Start the hub with <code>tools/demo/start-hub.ps1</code> (it listens on your network) and reopen this.</p>}
      </div>
    </div>}
  </>;
}
