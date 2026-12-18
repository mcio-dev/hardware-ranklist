const models = import.meta.glob('../gpu/intel/*.json', { eager: true, import: 'default' })

export default Object.values(models)
