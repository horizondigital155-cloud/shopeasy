import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const rupee=value=>'₹'+Number(value||0).toLocaleString('en-IN');
const STATUS_COLORS=['#17834a','#3777c8','#e28a19','#0e8a9a','#c94242','#727b82'];

export default function AdminDashboardCharts({lastSeven,orderStatusData,onViewOrders}){
 return <>
    <section className="dashboard-card dashboard-chart"><div className="dashboard-card-head"><div><h3>Sales by day</h3><p>Last 7 days: order creation date</p></div><button className="link" onClick={onViewOrders}>View orders</button></div>
   <div className="dashboard-recharts"><ResponsiveContainer width="100%" height="100%"><BarChart data={lastSeven} margin={{top:12,right:12,left:4,bottom:0}}><CartesianGrid stroke="#e7ece8" strokeDasharray="3 3" vertical={false}/><XAxis dataKey="label" tickLine={false} axisLine={false}/><YAxis width={48} tickLine={false} axisLine={false} tickFormatter={value=>`₹${value}`}/><Tooltip formatter={value=>rupee(value)} labelStyle={{color:'#17231c'}}/><Bar dataKey="sales" name="Sales" fill="#16834a" radius={[4,4,0,0]} maxBarSize={42}/></BarChart></ResponsiveContainer></div>
  </section>
  <section className="dashboard-card dashboard-status-chart"><div className="dashboard-card-head"><div><h3>Orders by status</h3><p>{orderStatusData.reduce((sum,item)=>sum+item.value,0)} total orders</p></div></div>
   {orderStatusData.length?<><div className="dashboard-pie"><ResponsiveContainer width="100%" height="100%"><PieChart><Tooltip formatter={(value,name)=>[`${value} orders`,name]}/><Pie data={orderStatusData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius="82%" paddingAngle={2}>{orderStatusData.map((entry,index)=><Cell key={entry.name} fill={STATUS_COLORS[index%STATUS_COLORS.length]}/>)}</Pie></PieChart></ResponsiveContainer></div><ul className="dashboard-status-legend">{orderStatusData.map((entry,index)=><li key={entry.name}><span style={{background:STATUS_COLORS[index%STATUS_COLORS.length]}}/>{entry.name}<b>{entry.value}</b></li>)}</ul></>:<p className="dashboard-empty">Abhi koi order nahi hai.</p>}
  </section>
 </>;
}