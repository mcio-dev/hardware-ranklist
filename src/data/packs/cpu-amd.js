const models = import.meta.glob('../cpu/amd/*.json', { eager: true, import: 'default' })

export default Object.values(models)
