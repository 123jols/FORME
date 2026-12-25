import type { Metadata } from "next";
import { DeviceCheck } from "@/components/device-check/DeviceCheck";

export const metadata: Metadata = { title: "Device check", robots: { index: false } };
export default function Page() { return <DeviceCheck />; }
