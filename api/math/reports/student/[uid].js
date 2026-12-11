const {reportsHandler}=require('../../../../server/reports-handler.cjs');
const {getServices}=require('../../../../server/firebase.cjs');
module.exports=reportsHandler(getServices);
