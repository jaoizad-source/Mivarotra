import type { Metadata } from "next";
import "./globals.css";
export const metadata:Metadata={title:"MIVAROTRA — La marketplace malgache",description:"Achetez et vendez facilement à Madagascar."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="fr"><body>{children}</body></html>}
