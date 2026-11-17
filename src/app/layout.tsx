import "~/styles/globals.css";

import type { Metadata } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";

import { env } from "~/env";
import { TRPCReactProvider } from "~/trpc/react";

const description =
	"Write, sign and verify text with C2PA Content Credentials and CAWG identity. Every copy carries an invisible watermark that leads back to the signed original.";

export const metadata: Metadata = {
	// Link previews (Slack, social sites) need absolute image URLs, on the
	// public domain rather than Cloud Run's internal host.
	metadataBase: env.BETTER_AUTH_URL ? new URL(env.BETTER_AUTH_URL) : undefined,
	title: "Textotron",
	description,
	// The image comes from opengraph-image.png and twitter-image.png.
	openGraph: {
		siteName: "Textotron",
		title: "Textotron",
		description,
		type: "website",
	},
	twitter: { card: "summary_large_image", title: "Textotron", description },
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
