const packs = {
  cpu: [() => import('./packs/cpu-intel.js'), () => import('./packs/cpu-amd.js')],
  gpu: [
    () => import('./packs/gpu-nvidia.js'),
    () => import('./packs/gpu-amd.js'),
    () => import('./packs/gpu-intel.js'),
  ],
}

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0))

export async function loadCatalog(kind, onProgress) {
  const loaders = packs[kind]
  const items = []
  for (const [index, load] of loaders.entries()) {
    const { default: models } = await load()
    items.push(...models)
    onProgress(index + 1, loaders.length)
    await nextTask()
  }
  return items
}
