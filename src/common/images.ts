
function getImageDictionary(folder: string[]): Record<string, string> {
  return folder.reduce<Record<string, string>>((dict, image) => {
    const key = image.slice(Math.min(image.length, image.lastIndexOf('/') + 1), image.lastIndexOf('.')).split('-')[0]
    if (key == undefined) {
        return dict;
    }
    return {...dict, [key]: image};
  }, {});
}

const assetsFolder = Object.values(import.meta.glob<string>('@/assets/*.{png,jpg,jpeg,PNG,JPEG}', { eager: true, query: '?url', import: 'default' }))
const assetsImages = getImageDictionary(assetsFolder);

export default {
    assetsImages
}