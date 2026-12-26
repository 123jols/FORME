"use client";
import { useState } from "react";
import { Create } from "@/components/body/Create";
import { MyBody } from "@/components/body/MyBody";
import { useHydrated, useStudio } from "@/state";

/** An untouched body starts at the choice. Whoever already has one goes straight to it, and it looks as it did. */
const untouched = () => { const { body } = useStudio.getState(); return !body.model && body.updatedAt.startsWith("1970"); };

export function BodyStudio() {
  return useHydrated() ? <Screens /> : <main aria-busy="true"><h1 className="sr-only">My Body</h1></main>;
}
function Screens() {
  const [choosing, setChoosing] = useState(untouched);
  return choosing ? <Create onDone={() => setChoosing(false)} /> : <MyBody onModel={() => setChoosing(true)} />;
}
