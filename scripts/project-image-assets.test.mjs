import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  readProjectImageReferences,
  validateProjectImageSource,
} from "./project-image-assets.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const expectedImages = [
  "/images/Projects/ghost0Assistant.png",
  "/images/Projects/Penetration Testing on Metasploitable2.png",
  "/images/Projects/websiteHacking.png",
  "/images/Projects/cctv.png",
  "/images/Projects/passwordCrackingProject.png",
  "/images/Projects/Enterprise Windows Administration Journey.jpeg",
  "/images/Projects/rhsa.png",
  "/images/Projects/bash_scripts.png",
];

test("all project image references resolve to the original case-correct assets", async () => {
  const references = await readProjectImageReferences(root);
  assert.deepEqual(
    references.map((entry) => entry.image),
    expectedImages,
  );
  await validateProjectImageSource(root, references);
});
