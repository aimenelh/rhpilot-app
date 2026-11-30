/* eslint-disable @next/next/no-img-element -- next/og (Satori) ne rend que des <img> */
// Image de partage de la campagne : la vignette qui s'affiche quand le lien est
// publié sur X, LinkedIn, WhatsApp ou envoyé par SMS. Elle montre l'écran
// verrouillé de Claire, sans la marque : la page la révèle à la fin.
import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Tu as trouvé le téléphone de Claire. Fouille-le.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// DM Sans, la police du site, en versions statiques (Satori ne lit ni le woff2 ni les polices
// variables), et le fond d'écran en data URI. Chargés à la génération de l'image seulement :
// la page importe ce module pour ses métadonnées, sans rien télécharger.
async function loadAssets() {
  const [regular, bold, photo] = await Promise.all([
    fetch(new URL("./dm-sans-400.ttf", import.meta.url)).then((response) => response.arrayBuffer()),
    fetch(new URL("./dm-sans-700.ttf", import.meta.url)).then((response) => response.arrayBuffer()),
    fetch(new URL("./fond-claire.jpg", import.meta.url)).then((response) => response.arrayBuffer()),
  ]);
  const bytes = new Uint8Array(photo);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return { regular, bold, background: `data:image/jpeg;base64,${btoa(binary)}` };
}

const BUBBLE = "M12 3C6.5 3 2 6.6 2 11c0 2.4 1.3 4.5 3.4 6L4.6 21l4.3-2.3c1 .2 2 .3 3.1.3 5.5 0 10-3.6 10-8s-4.5-8-10-8Z";
const MAIL = "M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11Zm1.8.4 7.2 5.4 7.2-5.4";

const NOTIFICATIONS = [
  { color: "#22a45d", icon: BUBBLE, fill: true, title: "Julie Dubois", time: "maintenant", text: "Du coup je peux poser mes congés ? Je dois réserver le train" },
  { color: "#2b6fe8", icon: MAIL, fill: false, title: "Cabinet Morel", time: "7 min", text: "Variables de paie : il me les faut avant jeudi" },
  { color: "#22a45d", icon: BUBBLE, fill: true, title: "Karim Benali", time: "16 min", text: "Du coup ma période d'essai c'est fini ou pas ?" },
];


export default async function Image() {
  const { regular, bold, background } = await loadAssets();
  const fonts = [
    { name: "DM Sans", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "DM Sans", data: bold, weight: 700 as const, style: "normal" as const },
  ];
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: "radial-gradient(circle at 70% 40%, #3a2420 0%, #0c0b0b 65%)", fontFamily: "DM Sans", color: "#fff", padding: "0 0 0 90px" }}>
      <div style={{ display: "flex", flexDirection: "column", width: 560, gap: 26 }}>
        <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.06, letterSpacing: -1.5 }}>Tu as trouvé le téléphone de Claire.</div>
        <div style={{ fontSize: 30, lineHeight: 1.35, color: "rgba(255,255,255,0.66)" }}>Elle dirige une entreprise de douze personnes. Elle n&apos;a pas mis de code.</div>
        <div style={{ display: "flex", marginTop: 10 }}>
          <div style={{ display: "flex", padding: "16px 30px", borderRadius: 999, background: "#fff", color: "#111", fontSize: 28, fontWeight: 700 }}>Fouille-le</div>
        </div>
      </div>
      <div style={{ display: "flex", marginLeft: 90, marginTop: 150, width: 420, height: 760, padding: 12, borderRadius: 64, background: "#1c1c1f", boxShadow: "0 0 0 2px #3a3a3e" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "relative", width: "100%", height: "100%", borderRadius: 52, padding: "22px 12px 0", overflow: "hidden", background: "#6b6258" }}>
          <img src={background} alt="" width={396} height={736} style={{ position: "absolute", top: 0, left: 0, width: 396, height: 736, objectFit: "cover", objectPosition: "50% 38%" }} />
          <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: 396, height: 736, background: "linear-gradient(180deg, rgba(10,8,6,0.55) 0%, rgba(10,8,6,0.2) 35%, rgba(10,8,6,0) 55%)" }} />
          <div style={{ display: "flex", width: 124, height: 34, borderRadius: 20, background: "#000" }} />
          <div style={{ display: "flex", marginTop: 26, fontSize: 104, fontWeight: 700, letterSpacing: -3, color: "rgba(255,255,255,0.92)" }}>08:47</div>
          <div style={{ display: "flex", flexDirection: "column", width: "100%", gap: 8, marginTop: 150 }}>
            {NOTIFICATIONS.map((item) => (
              <div key={item.title} style={{ display: "flex", gap: 12, padding: "13px 16px", borderRadius: 24, background: "rgba(245,241,238,0.82)", color: "#111" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, borderRadius: 10, background: item.color, flexShrink: 0 }}>
                  <svg width="24" height="24" viewBox="0 0 24 24"><path d={item.icon} fill={item.fill ? "#fff" : "none"} stroke="#fff" strokeWidth={item.fill ? 0 : 2} strokeLinecap="round" strokeLinejoin="round" /></svg>
                </div>
                <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 17 }}>
                    <span style={{ fontWeight: 700 }}>{item.title}</span>
                    <span style={{ color: "rgba(0,0,0,0.5)", fontSize: 15 }}>{item.time}</span>
                  </div>
                  <div style={{ display: "flex", fontSize: 17, lineHeight: 1.3 }}>{item.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>,
    { ...size, fonts },
  );
}
