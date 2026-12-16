const {createHandler}=require('../../server/handler.cjs');
const {getServices}=require('../../server/firebase.cjs');
module.exports=createHandler({getServices});
