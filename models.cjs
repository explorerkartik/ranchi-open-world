// Index 4 is reserved for the scenery scooter, not a player vehicle.
exports.validModel = (id) => Number.isInteger(id) && id >= 0 && id <= 15 && id !== 4;
