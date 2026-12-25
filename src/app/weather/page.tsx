import type { Metadata } from "next";
import { WeatherPage } from "@/components/planning/WeatherPage";
export const metadata: Metadata = { title: "Weather" };
export default function Page() { return <WeatherPage />; }
