import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function readProjectImageReferences(root) {
  const source = await readFile(
    path.join(root, "src/routes/index.tsx"),
    "utf8",
  );
  const projectArray = source.match(
    /const PROJECTS\s*=\s*\[([\s\S]*?)\n\];/,
  )?.[1];
  assert.ok(projectArray, "Could not locate PROJECTS in src/routes/index.tsx");

  const references = [];
  for (const [, objectSource] of projectArray.matchAll(/\{([\s\S]*?)\}/g)) {
    const title = objectSource.match(/title:\s*"([^"]+)"/)?.[1];
    const image = objectSource.match(/img:\s*"([^"]+)"/)?.[1];
    if (title || image) {
      assert.ok(title, "Project image entry is missing its title");
      assert.ok(image, `Project "${title}" is missing its image path`);
      references.push({ title, image });
    }
  }
  return references;
}

export async function validateProjectImageSource(root, references) {
  assert.equal(references.length, 8, "Expected exactly eight project cards");
  assert.equal(
    new Set(references.map((entry) => entry.image)).size,
    references.length,
    "Project cards contain duplicate image references",
  );

  for (const { title, image } of references) {
    assert.match(
      image,
      /^\/images\/Projects\/[^/]+\.(?:png|jpeg)$/,
      `Invalid project image path for "${title}": ${image}`,
    );
    const imagePath = path.join(root, "public", image.slice(1));
    const bytes = await readFile(imagePath).catch((error) => {
      if (error?.code === "ENOENT") {
        throw new Error(
          `Missing exact-case project image for "${title}": ${image}`,
          { cause: error },
        );
      }
      throw error;
    });
    if (image.endsWith(".png")) {
      assert.deepEqual(
        [...bytes.subarray(0, 8)],
        [137, 80, 78, 71, 13, 10, 26, 10],
        `Project image is not a PNG: ${image}`,
      );
    } else {
      assert.deepEqual(
        [...bytes.subarray(0, 3)],
        [255, 216, 255],
        `Project image is not a JPEG: ${image}`,
      );
    }
  }
}
