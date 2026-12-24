width = 20;
// <- definition.variable

module box(size, r = 2) {
//     ^ definition.module
    cube(size);
//  ^ reference.call
}

function half(x) = x / 2;
//       ^ definition.function

box([width, half(width)]);
// <- reference.call
