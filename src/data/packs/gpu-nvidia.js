const models = import.meta.glob('../gpu/nvidia/*.json', { eager: true, import: 'default' })

export default Object.values(models)
