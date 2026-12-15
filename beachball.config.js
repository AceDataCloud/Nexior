module.exports = {
  ignorePatterns: ['node_modules', 'dist', '*.md'],
  hooks: {
    postpublish(_path, name, version) {
      const receipt = process.env.NEXIOR_NPM_PUBLISH_RECEIPT;
      if (receipt && name === require('./package.json').name) {
        require('node:fs').writeFileSync(receipt, JSON.stringify({ name, version }));
      }
    }
  }
};
