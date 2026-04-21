import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var prismaGlobal: ReturnType<typeof getPrismaClient>;
}

function getPrismaClient() {
  return new PrismaClient().$extends({
    query: {
      session: {
        async upsert({ args, query }) {
          if (args.update) {
            // @ts-ignore
            const { id, ...updateWithoutId } = args.update;
            args.update = updateWithoutId;
          }
          return query(args);
        },
        async update({ args, query }) {
          if (args.data) {
            // @ts-ignore
            const { id, ...dataWithoutId } = args.data;
            args.data = dataWithoutId;
          }
          return query(args);
        },
      },
    },
  });
}

const prisma = global.prismaGlobal ?? getPrismaClient();

if (process.env.NODE_ENV !== "production") {
  if (!global.prismaGlobal) {
    global.prismaGlobal = prisma;
  }
}

export default prisma;

