import "~/styles/globals.css";

import type { Metadata } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";

import { TRPCReactProvider } from "~/trpc/react";

export const metadata: Metadata = {
	title: "Textotron",
	description:
		"Write, sign and verify text with C2PA Content Credentials and CAWG identity. Every copy carries an invisible watermark that leads back to the signed original.",
};

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

const sourceSerif = Source_Serif_4({
	subsets: ["latin"],
	variable: "--font-source-serif",
});

export default function RootLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	return (
		<html className={`${inter.variable} ${sourceSerif.variable}`} lang="en">
			<body className="min-h-screen font-sans antialiased">
				<TRPCReactProvider>{children}</TRPCReactProvider>
			</body>
		</html>
	);
}
