// import { Inject, Provide } from '@midwayjs/core';
// import { EntityManager } from 'typeorm';

// /**
//  * 业务字段 last_time 通用更新工具
//  * 用于快速更新任意实体的最后操作时间
//  */
// @Provide()
// export class LastTimeUtil {
//   @Inject()
//   entityManager!: EntityManager;

//   /**
//    * 更新单条数据的 last_time 字段
//    * @param entity 实体类（如 UserEntity、OrderEntity）
//    * @param id 数据ID
//    * @param time 自定义时间（默认当前时间）
//    */
//   async updateLastTime<T>(
//     entity: { new (): T },
//     id: number | string,
//     time?: Date
//   ) {
//     try {
//       const updateTime = time || new Date();
//       // TypeORM 更新
//       await this.entityManager.update(entity, { id }, { lastTime: updateTime });
//     } catch (error) {
//       return false;
//     }
//   }

//   /**
//    * 批量更新多条数据的 last_time 字段
//    * @param entity 实体类
//    * @param ids ID数组
//    * @param time 自定义时间
//    */
//   async batchUpdateLastTime<T>(
//     entity: { new (): T },
//     ids: (number | string)[],
//     time?: Date
//   ) {
//     if (!ids || ids.length === 0) return false;

//     try {
//       const updateTime = time || new Date();
//       await this.entityManager.update(
//         entity,
//         { id: In(ids) }, // TypeORM In 查询
//         { lastTime: updateTime }
//       );
//     } catch (error) {
//       return false;
//     }
//   }

//   /**
//    * 直接更新实体对象的 last_time（不操作数据库，仅赋值）
//    * @param entityObj 实体对象
//    * @param time 时间
//    */
//   setEntityLastTime(entityObj: any, time?: Date): void {
//     entityObj.lastTime = time || new Date();
//   }
// }

// // 导入缺失的 TypeORM 方法
// import { In } from 'typeorm';
