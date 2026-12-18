const models = import.meta.glob('../cpu/intel/*.json', { eager: true, import: 'default' })

export default Object.values(models)
