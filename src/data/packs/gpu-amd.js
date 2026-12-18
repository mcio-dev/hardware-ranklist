const models = import.meta.glob('../gpu/amd/*.json', { eager: true, import: 'default' })

export default Object.values(models)
