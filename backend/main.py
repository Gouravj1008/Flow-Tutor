from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Dict, Any

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=['*'],
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)

class Pipeline(BaseModel):
    nodes: List[Dict[str, Any]]
    edges: List[Dict[str, Any]]

@app.get('/')
def read_root():
    return {'Ping': 'Pong'}

@app.post('/pipelines/parse')
def parse_pipeline(pipeline: Pipeline):
    num_nodes = len(pipeline.nodes)
    num_edges = len(pipeline.edges)
    
    # Check if the graph is a DAG using Kahn's algorithm
    adj_list = {node.get('id'): [] for node in pipeline.nodes if node.get('id')}
    in_degree = {node.get('id'): 0 for node in pipeline.nodes if node.get('id')}
    
    # Build the graph
    for edge in pipeline.edges:
        source = edge.get('source')
        target = edge.get('target')
        
        # Only add edges between nodes that exist
        if source in adj_list and target in adj_list:
            adj_list[source].append(target)
            in_degree[target] += 1
            
    # Find all nodes with 0 in-degree
    queue = [node_id for node_id, degree in in_degree.items() if degree == 0]
    visited_count = 0
    
    # Process the queue
    while queue:
        current = queue.pop(0)
        visited_count += 1
        
        for neighbor in adj_list[current]:
            in_degree[neighbor] -= 1
            if in_degree[neighbor] == 0:
                queue.append(neighbor)
                
    # If we visited all nodes that are part of the graph, there are no cycles
    is_dag = (visited_count == len(adj_list))
    
    return {
        'num_nodes': num_nodes,
        'num_edges': num_edges,
        'is_dag': is_dag
    }
